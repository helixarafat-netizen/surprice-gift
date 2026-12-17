import {ChangeEvent, useCallback, useEffect, useMemo, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Lock,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  addPhoto,
  getPhotos,
  removePhoto,
  StoredPhoto,
  updatePhotoCaption,
} from '../utils/photoDb';

interface MemoriesGalleryProps {
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onToast: (message: string) => void;
}

interface PhotoWithUrl extends StoredPhoto {
  url: string;
}

interface PendingUploadItem {
  file: File;
  previewUrl: string;
  caption: string;
}

export function MemoriesGallery({
  isAdmin,
  onOpenAdmin,
  onToast,
}: MemoriesGalleryProps) {
  const [photos, setPhotos] = useState<StoredPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StoredPhoto | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Pending upload modal so user can write custom notes for each added photo
  const [pendingUploads, setPendingUploads] = useState<PendingUploadItem[]>([]);
  const [savingUploads, setSavingUploads] = useState(false);

  // Edit existing photo caption modal
  const [editingPhoto, setEditingPhoto] = useState<StoredPhoto | null>(null);
  const [editCaptionDraft, setEditCaptionDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadPhotos = useCallback(async () => {
    try {
      const items = await getPhotos();
      setPhotos(items);
    } catch {
      onToast('Photo storage is unavailable in this browser.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  const photosWithUrls = useMemo<PhotoWithUrl[]>(() => {
    return photos.map((p) => ({
      ...p,
      url: URL.createObjectURL(p.blob),
    }));
  }, [photos]);

  useEffect(() => {
    return () => {
      photosWithUrls.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [photosWithUrls]);

  useEffect(() => {
    return () => {
      pendingUploads.forEach((u) => URL.revokeObjectURL(u.previewUrl));
    };
  }, [pendingUploads]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % photosWithUrls.length,
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + photosWithUrls.length) % photosWithUrls.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, photosWithUrls.length]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/'),
    );
    e.target.value = '';
    if (!files.length) return;

    const prepared: PendingUploadItem[] = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      caption: '',
    }));
    setPendingUploads(prepared);
  };

  const cancelUploads = () => {
    pendingUploads.forEach((u) => URL.revokeObjectURL(u.previewUrl));
    setPendingUploads([]);
  };

  const saveUploads = async () => {
    if (!pendingUploads.length) return;
    setSavingUploads(true);
    try {
      for (const item of pendingUploads) {
        const cleanCaption = item.caption.trim();
        await addPhoto({
          blob: item.file,
          name: item.file.name,
          caption: cleanCaption || 'A sweet memory ♡',
          created: Date.now(),
        });
      }
      const count = pendingUploads.length;
      pendingUploads.forEach((u) => URL.revokeObjectURL(u.previewUrl));
      setPendingUploads([]);
      await loadPhotos();
      onToast(`${count} photo(s) added 💕`);
    } catch {
      onToast('Could not save photos. Your browser storage may be full.');
    } finally {
      setSavingUploads(false);
    }
  };

  const openEditModal = (photo: StoredPhoto) => {
    setEditingPhoto(photo);
    setEditCaptionDraft(photo.caption ?? photo.name ?? '');
  };

  const saveEditedCaption = async () => {
    if (!editingPhoto) return;
    setSavingEdit(true);
    try {
      const nextCaption = editCaptionDraft.trim() || 'A sweet memory ♡';
      await updatePhotoCaption(Number(editingPhoto.id), nextCaption);
      await loadPhotos();
      setEditingPhoto(null);
      onToast('Photo note updated 💗');
    } catch {
      onToast('Could not update this note. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await removePhoto(Number(pendingDelete.id));
      await loadPhotos();
      onToast('Photo removed 💗');
      setPendingDelete(null);
      setLightboxIndex(null);
    } catch {
      onToast('Could not delete this photo. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const activePhoto =
    lightboxIndex !== null && photosWithUrls[lightboxIndex]
      ? photosWithUrls[lightboxIndex]
      : null;

  const getDisplayCaption = (photo: StoredPhoto) =>
    photo.caption?.trim() || photo.name || 'A sweet memory ♡';

  return (
    <section id="memoriesSection" className="mt-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
            Our favourite moments
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold italic text-[#6a2c48] sm:text-4xl">
            Our Little Memories 📸
          </h2>
        </div>

        {isAdmin ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_8px_22px_rgba(201,59,107,0.26)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(201,59,107,0.34)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#c93b6b]">
            <ImagePlus className="h-4 w-4 shrink-0" />
            <span>Add photos</span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        ) : (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#f2c8d8] bg-white px-4 py-2 text-xs font-semibold text-[#7d3655] whitespace-nowrap shadow-sm transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Admin login to edit</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-[24px] border border-dashed border-[#eab4c9] bg-white/70 px-6 py-12 text-center text-sm text-[#9c657d]">
          Loading our memory wall...
        </div>
      ) : photosWithUrls.length === 0 ? (
        <div className="rounded-[26px] border-2 border-dashed border-[#eab4c9] bg-white/75 px-6 py-12 text-center transition-colors duration-200 hover:border-[#d87ca0] hover:bg-white">
          <p className="text-base text-[#8f5770]">
            Your memory wall is waiting for its first photo. Add your favourite pictures together and write whatever note you like! 💕
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {photosWithUrls.map((photo, index) => {
            const tiltDeg = index % 2 === 0 ? '-1.4deg' : '1.4deg';
            return (
              <article
                key={photo.id}
                style={{transform: `rotate(${tiltDeg})`}}
                className="polaroid-card group relative rounded-[22px] border border-[#f6dce6] bg-white p-2.5 pb-4 shadow-[0_10px_28px_rgba(173,72,112,0.12)]"
              >
                <button
                  type="button"
                  onClick={() => setLightboxIndex(index)}
                  className="block w-full cursor-pointer overflow-hidden rounded-[15px] bg-[#fdf2f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                >
                  <img
                    src={photo.url}
                    alt={getDisplayCaption(photo)}
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-105 sm:h-52"
                  />
                </button>

                {isAdmin ? (
                  <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        openEditModal(photo);
                      }}
                      title="Edit note"
                      aria-label="Edit photo note"
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f4d2df] bg-white/95 text-[#7d3655] opacity-90 shadow-md transition-all duration-150 hover:scale-110 hover:bg-[#c93b6b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setPendingDelete(photo);
                      }}
                      title="Delete photo"
                      aria-label={`Delete ${getDisplayCaption(photo)}`}
                      className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f4d2df] bg-white/95 text-[#b83666] opacity-90 shadow-md transition-all duration-150 hover:scale-110 hover:bg-[#c93b6b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                <p className="mt-3 line-clamp-2 px-1 text-center font-display text-lg font-medium text-[#6e334e]">
                  {getDisplayCaption(photo)}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Photo Custom Caption Modal */}
      {pendingUploads.length > 0 ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Write your photo captions"
        >
          <div className="animate-pop-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-display text-3xl font-bold italic text-[#6a2c48]">
                Write About Your Photo 💗
              </h3>
              <button
                type="button"
                onClick={cancelUploads}
                aria-label="Close"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6] hover:text-[#b8295c]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {pendingUploads.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col gap-3 rounded-2xl border border-[#f4d6e2] bg-[#fff8fb] p-3.5 sm:flex-row sm:items-center"
                >
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-24 w-full shrink-0 rounded-xl object-cover sm:w-24"
                  />
                  <div className="flex-1">
                    <label className="mb-1 block text-xs font-semibold text-[#8f5770]">
                      Your custom caption / note
                    </label>
                    <textarea
                      rows={2}
                      maxLength={200}
                      value={item.caption}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPendingUploads((prev) =>
                          prev.map((p, i) =>
                            i === idx ? {...p, caption: val} : p,
                          ),
                        );
                      }}
                      placeholder="Write whatever you want here... 💕"
                      className="w-full resize-none rounded-xl border border-[#f0c5d6] bg-white px-3 py-2 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={cancelUploads}
                disabled={savingUploads}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] hover:bg-[#fff2f7]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveUploads()}
                disabled={savingUploads}
                className="cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-transform hover:-translate-y-0.5"
              >
                {savingUploads ? 'Saving...' : 'Save photo(s) 💗'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Edit Existing Photo Caption Modal */}
      {editingPhoto ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit photo note"
        >
          <div className="animate-pop-in w-full max-w-md rounded-[26px] border border-[#f5d5e1] bg-white p-6 shadow-2xl">
            <h3 className="font-display text-2xl font-bold italic text-[#6a2c48]">
              Edit Photo Note ✍️
            </h3>
            <textarea
              rows={3}
              maxLength={200}
              value={editCaptionDraft}
              onChange={(e) => setEditCaptionDraft(e.target.value)}
              placeholder="Write whatever you want..."
              className="mt-4 w-full resize-none rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
            />
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingPhoto(null)}
                disabled={savingEdit}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] hover:bg-[#fff3f8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveEditedCaption()}
                disabled={savingEdit}
                className="cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-md hover:-translate-y-0.5"
              >
                {savingEdit ? 'Saving...' : 'Save note 💗'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Fullscreen Lightbox */}
      {activePhoto && lightboxIndex !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#321321]/85 p-4 backdrop-blur-md"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
        >
          <div
            className="animate-pop-in relative max-h-[90vh] w-full max-w-3xl rounded-[28px] border border-white/20 bg-white p-3 shadow-2xl sm:p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close photo viewer"
              className="absolute top-5 right-5 z-20 grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-white/90 text-[#6a2c48] shadow-md transition-transform hover:scale-105 hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative overflow-hidden rounded-[20px] bg-[#fdf2f6]">
              <img
                src={activePhoto.url}
                alt={getDisplayCaption(activePhoto)}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-full object-contain"
              />
              {photosWithUrls.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + photosWithUrls.length) %
                          photosWithUrls.length,
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute top-1/2 left-3 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-[#6a2c48] shadow-md transition-transform hover:scale-105"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % photosWithUrls.length)
                    }
                    aria-label="Next photo"
                    className="absolute top-1/2 right-3 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-[#6a2c48] shadow-md transition-transform hover:scale-105"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-2 pb-1">
              <p className="font-display text-xl font-semibold text-[#6a2c48]">
                {getDisplayCaption(activePhoto)}
              </p>
              <div className="flex items-center gap-3">
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => openEditModal(activePhoto)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 py-1 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit note</span>
                  </button>
                ) : null}
                <span className="text-xs font-medium text-[#9f657e] tabular-nums">
                  {lightboxIndex + 1} / {photosWithUrls.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {pendingDelete ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-pop-in w-full max-w-sm rounded-[26px] border border-[#f5d5e1] bg-white p-6 shadow-2xl">
            <h3 className="font-display text-2xl font-bold text-[#6a2c48]">
              Remove this memory?
            </h3>
            <p className="mt-2 text-sm text-[#7f4e64]">
              Remove this photo from your memory wall?
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 py-2 text-sm font-medium text-[#7c485f] transition-colors hover:bg-[#fff3f8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className="cursor-pointer rounded-full bg-[#c93b6b] px-5 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#b22e5a]"
              >
                {deleting ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
