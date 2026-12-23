import './iframe-container.css';

export function IframeContainer({ title, src }: { title: string; src: string }) {
  return (
    <iframe
      title={title}
      src={src}
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      className="iframe-container"
    />
  );
}
