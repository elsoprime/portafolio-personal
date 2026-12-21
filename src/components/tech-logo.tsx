import { CodeIcon } from '@/components/code-icon';
import { getTechBrand } from '@/lib/tech-brands';

export function TechLogo({ name }: { name: string }) {
  const brand = getTechBrand(name);

  if (!brand) {
    return <CodeIcon />;
  }

  return (
    <svg className='ti' viewBox='0 0 24 24' aria-hidden='true' focusable='false' style={{ fill: brand.color }}>
      <path d={brand.path} />
    </svg>
  );
}
