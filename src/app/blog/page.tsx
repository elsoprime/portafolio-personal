import { Reveal } from '@/components/motion/reveal';
import { SiteFrame } from '@/components/site-frame';
import { getPosts } from '@/lib/strapi';

export default async function BlogPage() {
  const posts = await getPosts();

  return (
    <SiteFrame>
      <Reveal>
        <section className='subpage-hero'>
          <p className='kicker'>~$ tail -f /blog</p>
          <h1 className='title compact'>Blog técnico</h1>
          <p className='subcopy'>
            Notas de implementación sobre frontend, integración CMS y decisiones de arquitectura.
          </p>
        </section>
      </Reveal>

      <Reveal delay={0.08}>
        <section className='projects'>
          {posts.length === 0 ? (
            <article className='project-card'>
              <h2 className='project-title'>Publicaciones en preparación</h2>
              <p className='project-excerpt'>Pronto vas a encontrar mis notas en esta sección.</p>
            </article>
          ) : (
          <div className='post-grid'>
            {posts.map((post, idx) => (
              <Reveal key={post.id} delay={0.04 * idx}>
                <article className='project-card post-card'>
                  <h2 className='project-title'>{post.title}</h2>
                  <p className='project-excerpt'>{post.excerpt}</p>
                  <div className='tech-list'>
                    {post.tags.slice(0, 4).map((tag) => (
                      <span className='tech' key={`${post.id}-${tag}`}>
                        #{tag}
                      </span>
                    ))}
                    {post.readTime ? <span className='tech'>{post.readTime} min</span> : null}
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
          )}
        </section>
      </Reveal>
    </SiteFrame>
  );
}
