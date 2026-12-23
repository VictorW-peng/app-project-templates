export function ErrorState({ title, message }: { title: string; message?: string }) {
  return (
    <div role="alert">
      <strong>{title}</strong>
      {message ? <p>{message}</p> : null}
    </div>
  );
}
