import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { uploadApi } from '../api/index.js';
import ImageWithFallback from './ui/ImageWithFallback.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getApiErrorMessage } from '../utils/format.js';

// One consistent, always-visible remove control. It sits on a dark translucent
// surface so it stays legible over both light and dark photos, and it keeps a
// full 32px hit area on touch screens.
const removeButtonClass =
  'focus-ring absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-pine/80 text-white ring-1 ring-inset ring-white/25 backdrop-blur-sm transition duration-150 hover:bg-error focus-visible:bg-error';

export default function ImageUploader({
  images = [],
  onChange,
  max = 6,
  defaultImage,
  onRemoveDefault,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  async function handleFiles(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    if (images.length + files.length > max) {
      toast(`You can add up to ${max} images.`, 'error');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const response = await uploadApi.image(file);
        uploaded.push(response.data);
      }
      onChange([...images, ...uploaded]);
    } catch (error) {
      toast(getApiErrorMessage(error), 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function removeImage(index) {
    onChange(images.filter((_, currentIndex) => currentIndex !== index));
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {!images.length && defaultImage ? (
          <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-canvas">
            <img
              src={defaultImage}
              alt="Default facility cover"
              className="h-full w-full object-cover"
            />
            <span className="absolute bottom-2 left-2 rounded-full bg-pine px-2 py-1 text-[10px] font-semibold text-white">
              Default cover
            </span>
            <button
              type="button"
              onClick={onRemoveDefault}
              className={removeButtonClass}
              aria-label="Remove default image"
              title="Remove default image"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {images.map((image, index) => (
          <div
            key={`${image.url}-${index}`}
            className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-canvas"
          >
            <ImageWithFallback
              src={image.url}
              fallbackSrc={defaultImage}
              alt={`Facility upload ${index + 1}`}
              className="h-full w-full"
            />
            <button
              type="button"
              onClick={() => removeImage(index)}
              className={removeButtonClass}
              aria-label={`Remove image ${index + 1}`}
              title="Remove image"
            >
              <X className="h-4 w-4" />
            </button>
            {index === 0 ? (
              <span className="absolute bottom-2 left-2 rounded-full bg-pine px-2 py-1 text-[10px] font-semibold text-white">
                Cover
              </span>
            ) : null}
          </div>
        ))}

        {images.length < max ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ink/20 bg-surface text-ink-soft transition hover:border-ink/40 hover:text-ink disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <ImagePlus className="h-6 w-6" />
            )}
            <span className="text-xs font-semibold">
              {uploading ? 'Uploading…' : 'Add photo'}
            </span>
          </button>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleFiles}
      />
      <p className="mt-2 text-xs text-ink-soft">
        JPEG, PNG or WebP · up to 5 MB each · first image is the cover. Photos are optional:
        remove the default cover or any upload with the × button.
      </p>
    </div>
  );
}
