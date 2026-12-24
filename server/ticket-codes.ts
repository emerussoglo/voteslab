import { randomInt } from 'node:crypto';

export function ticketCodePrefix(eventTitle: string): string {
  return eventTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4)
    .padEnd(4, 'X');
}

export function generateTicketCode(eventTitle: string): string {
  return `VL-${ticketCodePrefix(eventTitle)}-${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
}
