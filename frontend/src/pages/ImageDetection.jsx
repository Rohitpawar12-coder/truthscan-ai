import PageHeader from "../components/PageHeader.jsx";
import UploadAnalyzer from "../components/UploadAnalyzer.jsx";

export default function ImageDetection() {
  return (
    <>
      <PageHeader title="Image detection">
        Upload a photo with one or more faces. Each face is cropped and scored by the model, and the highest score decides the verdict.
      </PageHeader>
      <UploadAnalyzer kind="image" endpoint="/api/analysis/image" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        maxMb={10} hint="JPEG, PNG or WebP, up to 10 MB. Faces should be visible and mostly frontal." />
    </>
  );
}
