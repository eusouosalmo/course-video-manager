/** How the recorder opens the camera through DirectShow, for recording and preview alike. */

export const CAM_DSHOW_FRAMERATE = "29.97";

/**
 * How many bytes of frames DirectShow may hold for ffmpeg: 4K NV12 is 12.4 MB
 * a frame. The capture feeds every take, which must never drop one, so it
 * may hold about four seconds' worth.
 */
const RTBUF = "1500M";

/**
 * The camera's DirectShow mode. eusouosalmo's fork records an iPhone through
 * Iriun Webcam (over USB, with Apple's driver). Its virtual camera gave only
 * 14-21 fps at 1440p but a steady 30 at 1080p (measured 2026-11-09), so it is
 * opened at 1080p and scaled up on the GPU to camera.mkv's 1440p, which the
 * rest of CVM expects. Iriun sends only the size picked in its own app: keep it
 * at 1920x1080. At that size it accepts bgr24 (its yuyv422 was refused at
 * 1440p, and it has no nv12), so the frame is converted to nv12 on the CPU
 * before it goes to the GPU (`CAMERA_TO_GPU_FORMAT`).
 */
const CAMERA_DSHOW_SIZE = "1920x1080";
const CAMERA_DSHOW_PIXEL_FORMAT = "bgr24";
/**
 * Prefix for every chain that uploads the camera to the GPU: DirectShow's
 * bgr24 arrives bottom-up (a DIB), so it is flipped upright first, then made
 * nv12, which hwupload_cuda takes and bgr24 it does not.
 */
export const CAMERA_TO_GPU_FORMAT = "vflip,format=nv12,";

/** The camera as DirectShow opens it, for recording and preview alike. */
export const camLinkInput = (camera: string) => [
  "-f",
  "dshow",
  "-rtbufsize",
  RTBUF,
  "-video_size",
  CAMERA_DSHOW_SIZE,
  "-framerate",
  CAM_DSHOW_FRAMERATE,
  "-pixel_format",
  CAMERA_DSHOW_PIXEL_FORMAT,
  "-i",
  `video=${camera}`,
];
