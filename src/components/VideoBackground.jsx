// Renders bg.mp4 as a full-screen looping video background.
// Place your video at /public/bg.mp4
// The overlay darkens it so text stays readable.

export default function VideoBackground({ overlayOpacity = 0.6 }) {
  return (
    <div className="video-bg-wrapper">
      <video
        className="video-bg"
        src="/bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
      />
      <div
        className="video-bg-overlay"
        style={{ background: `rgba(0,0,0,${overlayOpacity})` }}
      />
    </div>
  );
}
