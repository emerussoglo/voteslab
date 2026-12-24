import assert from 'node:assert/strict';
import test from 'node:test';
import { createPdfReport } from './pdf-export.ts';

test('PDF reports are generated in portrait orientation', () => {
  const pdf = createPdfReport({
    filename: 'portrait',
    title: 'Relevé',
    columns: ['Date', 'Événement'],
    rows: [['2026-12-24', 'Gala']],
  });
  assert.ok(pdf.internal.pageSize.getWidth() < pdf.internal.pageSize.getHeight());
});
