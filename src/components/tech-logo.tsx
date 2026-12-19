import { Code2 } from 'lucide-react';
import { getTechBrand } from '@/lib/tech-brands';

export function TechLogo({ name }: { name: string }) {
  const brand = getTechBrand(name);

  if (!brand) {
    return <Code2 className='w-4 h-4' />;
  }

  return (
    <svg
      className='w-4 h-4'
      viewBox='0 0 24 24'
      role='img'
      aria-label={brand.title}
      style={{ color: `#${brand.hex}` }}
    >
      <path fill='currentColor' d={brand.path} />
    </svg>
  );
}
