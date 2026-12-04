import type { ComplaintStatusLabel } from '@/types/awaz';

export function getStatusBadgeClasses(
  status: ComplaintStatusLabel,
  withBorder = false
): string {
  if (status === 'Email sent from your Gmail' || status === 'Reference number added') {
    return withBorder
      ? 'bg-primary/15 border-primary/40 text-primary'
      : 'bg-primary/15 text-primary';
  }
  if (status === 'WhatsApp opened' || status === 'Draft saved in your Gmail') {
    return withBorder
      ? 'bg-lavender/15 border-lavender/40 text-lavender'
      : 'bg-lavender/15 text-lavender';
  }
  return withBorder
    ? 'bg-surface-2 border-white/10 text-white'
    : 'bg-surface-2 text-white';
}
