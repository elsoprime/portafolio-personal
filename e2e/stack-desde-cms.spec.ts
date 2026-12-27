import { expect, test, type APIRequestContext, type Locator } from '@playwright/test';
import { z } from 'zod';

// The Stack comes from the profile's skills in Strapi (odd/tasks/stack-desde-cms.md): the expectations are derived from the live API, the
// way e2e/sections.spec.ts does for the headline. Without skills the fixed wall stays (checked by the fixed-wall tests in sections.spec.ts
// and secciones-chiloe.spec.ts, which skip when the CMS has skills).

test.setTimeout(90_000);

const strapi = process.env.STRAPI_URL ?? 'http://localhost:1337';

const Profile = z.object({ data: z.object({ skills: z.array(z.object({ name: z.string(), level: z.string(), group: z.string() })).nullish() }) });
const Projects = z.object({ data: z.array(z.object({ title: z.string(), tech: z.array(z.string()).nullish() })) });

async function liveStack(request: APIRequestContext) {
  const profile = await request.get(`${strapi}/api/profile`).catch(() => null);
  const projects = await request.get(`${strapi}/api/projects`).catch(() => null);
  const skills = profile?.ok() ? (Profile.parse(await profile.json()).data.skills ?? []) : [];
  const list = projects?.ok() ? Projects.parse(await projects.json()).data : [];
  const courses = new Map<string, { name: string; level: string; projects: string[] }[]>();
  for (const skill of skills) {
    const key = skill.group.trim() || 'Otras';
    const used = list.filter((project) => (project.tech ?? []).some((tech) => tech.trim().toLowerCase() === skill.name.trim().toLowerCase())).map((project) => project.title);
    courses.set(key, [...(courses.get(key) ?? []), { name: skill.name.trim(), level: skill.level.trim(), projects: used }]);
  }
  return courses;
}

const bringIntoView = (target: Locator) => target.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
const turned = (tile: Locator) => tile.locator('.tj-in').evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11);

test.describe('Stack from the CMS skills', () => {
  test('shows one course per skill group and one tejuela per skill, each with its name and level in front', async ({ page, request }) => {
    const courses = await liveStack(request);
    test.skip(courses.size === 0, 'the profile has no skills: the fixed wall applies');
    await page.goto('/');
    await expect(page.locator('#stack .course')).toHaveCount(courses.size);
    await expect(page.locator('#stack .course h3')).toHaveText([...courses.keys()]);
    const tiles = [...courses.values()].flat();
    await expect(page.locator('#stack button.tj')).toHaveCount(tiles.length);
    await expect(page.locator('#stack button.tj[aria-pressed="false"]')).toHaveCount(tiles.length);
    for (const [index, tile] of tiles.entries()) {
      const front = page.locator('#stack button.tj').nth(index).locator('.front');
      await expect(front.locator('b')).toHaveText(tile.name);
      // A skill without a level shows no level line (stack-section.tsx renders it only when there is one).
      if (tile.level) await expect(front.locator('.level')).toHaveText(tile.level);
      else await expect(front.locator('.level')).toHaveCount(0);
    }
    let course = 0;
    for (const [, group] of courses) {
      await expect(page.locator('#stack .course').nth(course).locator('.course-label p')).toContainText(`· ${group.length}`);
      course += 1;
    }
  });

  test('the back lists the projects that use the technology, or says there are none', async ({ page, request }) => {
    const courses = await liveStack(request);
    test.skip(courses.size === 0, 'the profile has no skills: the fixed wall applies');
    await page.goto('/');
    for (const [index, tile] of [...courses.values()].flat().entries()) {
      const back = page.locator('#stack button.tj').nth(index).locator('.back');
      if (tile.projects.length > 0) {
        await expect(back.locator('b')).toHaveText(`${tile.projects.length} ${tile.projects.length === 1 ? 'proyecto' : 'proyectos'}`);
        // The page orders the projects by the CMS `order`; the list is compared without caring about the order.
        const shown = ((await back.locator('small').textContent()) ?? '').split(', ');
        expect([...shown].sort()).toEqual([...tile.projects].sort());
      } else {
        await expect(back.locator('b')).toHaveText('Sin proyectos');
      }
    }
  });

  test('a tejuela turns on tap and keeps aria-pressed; Tab focuses it and Space pins it', async ({ page, request }) => {
    const courses = await liveStack(request);
    test.skip(courses.size === 0, 'the profile has no skills: the fixed wall applies');
    await page.goto('/');
    const first = page.locator('#stack button.tj').first();
    await bringIntoView(first);
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(0, 0);
    await expect.poll(() => turned(first)).toBeCloseTo(-1, 2);
    await first.click();
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    await page.mouse.move(0, 0);
    await expect.poll(() => turned(first)).toBeCloseTo(1, 2);

    await page.locator('#t-stack').focus();
    await page.keyboard.press('Tab');
    await expect(first).toBeFocused();
    await expect.poll(() => turned(first)).toBeCloseTo(-1, 2);
    await page.keyboard.press('Space');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
  });

  test('with reduced motion a tejuela turns at once, without the flip', async ({ page, request }) => {
    const courses = await liveStack(request);
    test.skip(courses.size === 0, 'the profile has no skills: the fixed wall applies');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const first = page.locator('#stack button.tj').first();
    await expect(first.locator('.tj-in')).toHaveCSS('transition-duration', '0s');
  });
});
