import { PegtopLoader } from '@/components/PegtopLoader';

export default function Loading() {
  return (
    <div className="vl-loading-state" role="status" aria-live="polite">
      <PegtopLoader label="Chargement..." />
    </div>
  );
}
