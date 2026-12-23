export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return <p aria-busy="true">{label}</p>;
}
