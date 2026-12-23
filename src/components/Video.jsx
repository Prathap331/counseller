import { useVideo } from './useMedia';

// Your own video is muted so you don't hear yourself. `off` hides the picture but keeps the sound.
export default function Video({ stream, label, own, off }) {
  const ref = useVideo(stream);
  return <video ref={ref} autoPlay playsInline muted={own} aria-label={label} style={off ? { opacity: 0 } : undefined} />;
}
