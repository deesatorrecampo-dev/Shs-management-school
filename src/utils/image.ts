export function resizeImageFileToDataUrl(file: File, onDone: (dataUrl: string) => void, onError: () => void) {
  const reader = new FileReader();
  reader.onload = () => {
    const src = typeof reader.result === 'string' ? reader.result : '';
    if (!src) {
      onError();
      return;
    }
    const img = new Image();
    img.onload = () => {
      const maxSize = 200;
      const size = Math.min(img.width, img.height);
      const sx = Math.max(0, (img.width - size) / 2);
      const sy = Math.max(0, (img.height - size) / 2);
      const target = Math.min(maxSize, size);
      const canvas = document.createElement('canvas');
      canvas.width = target;
      canvas.height = target;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onError();
        return;
      }
      ctx.drawImage(img, sx, sy, size, size, 0, 0, target, target);
      onDone(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = onError;
    img.src = src;
  };
  reader.onerror = onError;
  reader.readAsDataURL(file);
}
