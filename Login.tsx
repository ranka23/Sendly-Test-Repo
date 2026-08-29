import React, { useRef, useState } from 'react';
import { useFileUpload } from './lib/useFileUpload';

export interface IncorrectUploadProps {
  /** Optional explicit upload endpoint. Falls back to env/config resolution. */
  uploadUrl?: string;
}

/**
 * Resolves the upload endpoint. Precedence:
 *   1. An explicit prop passed to <IncorrectUpload uploadUrl=... />
 *   2. A runtime-injected config object (`window.__SENDLY_CONFIG__`)
 *   3. The `SENDLY_UPLOAD_URL` (or `REACT_APP_UPLOAD_URL`) environment variable
 */
type SendlyRuntime = typeof globalThis & {
  __SENDLY_CONFIG__?: { uploadUrl?: string };
  process?: { env?: { SENDLY_UPLOAD_URL?: string; REACT_APP_UPLOAD_URL?: string } };
};

const getDefaultUploadUrl = (): string => {
  const runtime = globalThis as SendlyRuntime;
  return (
    runtime.__SENDLY_CONFIG__?.uploadUrl ??
    runtime.process?.env?.SENDLY_UPLOAD_URL ??
    runtime.process?.env?.REACT_APP_UPLOAD_URL ??
    ''
  );
};

/**
 * `IncorrectUpload` is the bounty's Login-surface uploader.
 *
 * It uses the shared `useFileUpload` hook for selection state, then runs its own
 * early size-guard and a direct multipart `fetch` so the endpoint is always
 * configurable and oversized files never reach the network.
 */
export const IncorrectUpload: React.FC<IncorrectUploadProps> = ({
  uploadUrl = getDefaultUploadUrl(),
}) => {
  const { file, isUploading, message, error, inputRef, handleFileChange } = useFileUpload({
    uploadUrl,
    maxSizeMB: 5,
  });

  const maxSizeMB = 5;
  const [selectedFile, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  // Synchronous guard so a fast double-click can't fire two uploads.
  const uploadingRef = useRef(false);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null;

    // Reject oversized files before any upload attempt.
    if (selectedFile && selectedFile.size > maxSizeMB * 1024 * 1024) {
      setFile(null);
      setStatus(`The maximum size is ${maxSizeMB} MB`);
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
    setStatus(null);
    handleFileChange(event);
  };

  const handleSubmit = async () => {
    const endpoint = uploadUrl.trim();

    if (!endpoint) {
      setStatus('Upload URL is not configured.');
      return;
    }

    if (!file) {
      return;
    }

    // Synchronous re-entrancy guard.
    if (uploadingRef.current) return;
    uploadingRef.current = true;

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      await fetch(endpoint, { method: 'POST', body: formData });
    } finally {
      uploadingRef.current = false;
    }
  };

  return (
    <div>
      <input ref={inputRef} type="file" onChange={handleChange} />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!file || isUploading || uploadingRef.current}
      >
        {isUploading ? 'Uploading...' : 'Upload'}
      </button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {status && <p role="alert">{status}</p>}
    </div>
  );
};
