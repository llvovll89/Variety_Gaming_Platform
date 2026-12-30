/** 저장할 사진의 긴 변. 게임에서는 작게만 그리고, 원본 크기로 두면 저장 공간(보통 5MB)이 금방 찬다. */
const PHOTO_SIDE = 512;

/** 긴 변이 side를 넘지 않는 크기. 작은 사진은 키우지 않는다. */
export function fitWithin(width: number, height: number, side = PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** 저장된 글이 이 파일이 만든 사진인지. 아니면(깨짐, 손댄 값) 쓰지 않는다. */
export const isPhotoData = (value: string | null): value is string => value !== null && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value);

/** 고른 파일을 줄여 data URL로 만든다. 그림으로 읽을 수 없는 파일이면 던진다. */
export async function readPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('image without a size');
    const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(image, 0, 0, width, height);
    const data = canvas.toDataURL('image/webp', 0.88); // WebP를 못 만드는 브라우저는 PNG로 준다. 둘 다 투명한 곳을 지킨다.
    if (!isPhotoData(data)) throw new Error('could not encode');
    return data;
  } finally { URL.revokeObjectURL(url); }
}
