import PageHeader from "../components/PageHeader.jsx";
import UploadAnalyzer from "../components/UploadAnalyzer.jsx";

export default function VideoDetection() {
  return (
    <>
      <PageHeader title="Video detection">
        Frames are sampled evenly across the video, faces are scored in each, and the results are combined into one verdict with a per-frame timeline.
      </PageHeader>
      <UploadAnalyzer kind="video" endpoint="/api/analysis/video" accept=".mp4,.mov,.avi,.mkv,.webm,video/*"
        maxMb={200} hint="MP4, MOV, AVI, MKV or WebM, up to 200 MB. Longer videos are sampled, not scanned frame by frame." />
    </>
  );
}
