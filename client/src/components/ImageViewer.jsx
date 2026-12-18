import Lightbox from "yet-another-react-lightbox";
import Video from "yet-another-react-lightbox/plugins/video";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Download from "yet-another-react-lightbox/plugins/download";
import "yet-another-react-lightbox/styles.css";

export default function ImageViewer({ slides, index, close }) {
  return (
    <Lightbox
      open
      close={close}
      slides={slides}
      index={index}
      plugins={[Video, Zoom, Download]}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      render={
        slides.length === 1
          ? { buttonPrev: () => null, buttonNext: () => null }
          : {}
      }
    />
  );
}
