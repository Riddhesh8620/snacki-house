export function rupees(paise: number): string {
  return `₹${(paise / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;
}

export function imageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `/api/public/img/${path}`;
}