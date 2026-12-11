import { useEffect, useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import Alert from './ui/Alert';
import { Spinner } from './ui/Spinner';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
]);

export default function ProfilePictureEditor() {
  const { user, refresh } = useAuth();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const chooseFile = (event) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    setFile(null);
    setPreview('');
    setNotice(null);
    if (!selected) return;

    const extension = selected.name.split('.').pop()?.toLowerCase();
    const expectedType = allowedTypes.get(extension);
    if (!expectedType || selected.type !== expectedType) {
      setNotice({ type: 'error', text: 'Choose a JPG, JPEG, PNG, or WEBP image.' });
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setNotice({ type: 'error', text: 'The image must be 5 MB or smaller.' });
      return;
    }

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setNotice(null);
    try {
      const body = new FormData();
      body.append('profileImage', file);
      await api.post('/auth/profile-image', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFile(null);
      setPreview('');
      await refresh();
      setNotice({ type: 'success', text: 'Profile picture updated.' });
    } catch (error) {
      setNotice({ type: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await api.delete('/auth/profile-image');
      setFile(null);
      setPreview('');
      await refresh();
      setNotice({ type: 'success', text: 'Profile picture removed.' });
    } catch (error) {
      setNotice({ type: 'error', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  const clearSelection = () => {
    setFile(null);
    setPreview('');
    setNotice(null);
  };

  return (
    <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6" aria-labelledby="profile-picture-title">
      <Avatar
        name={user.name}
        src={preview || user.profileImage}
        className="h-24 w-24 shrink-0 text-2xl"
      />
      <div className="min-w-0 flex-1">
        <h2 id="profile-picture-title" className="text-lg font-semibold">Profile picture</h2>
        <p className="mt-1 text-sm text-slate-500">JPG, PNG, or WEBP. Maximum file size 5 MB.</p>
        {notice && <div className="mt-3"><Alert type={notice.type}>{notice.text}</Alert></div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="btn-secondary cursor-pointer">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {file ? 'Choose another' : user.profileImage ? 'Change picture' : 'Choose picture'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="sr-only"
              onChange={chooseFile}
              disabled={busy}
              aria-label="Choose a profile picture"
            />
          </label>
          {file && (
            <>
              <button type="button" className="btn-primary" onClick={upload} disabled={busy}>
                {busy ? <Spinner className="h-4 w-4 !text-white" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                Save picture
              </button>
              <button type="button" className="btn-ghost" onClick={clearSelection} disabled={busy}>Cancel</button>
            </>
          )}
          {!file && user.profileImage && (
            <button type="button" className="btn-ghost text-bad" onClick={remove} disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
              Remove picture
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
