import React, { useRef } from 'react';
import { useFileUpload } from '../lib/useFileUpload';

export interface FileUploadProps {
  accept?: string;
  maxSizeMB?: number;
  multiple?: boolean;
  uploadUrl?: string;
  onFilesSelected?: (files: File[]) => void;
  onUploadSuccess?: () => void;
  onUploadError?: (message: string) => void;
}

/**
 * Reusable file-upload component. This is a thin view layer over the shared
 * `useFileUpload` hook: the hook owns validation (size/accept), the multipart
 * POST, the abort logic and preview-URL cleanup. The component only renders the
 * input/buttons and adds its own synchronous re-entrancy guard on the upload
 * button so a double-click cannot trigger two uploads.
 */
export const FileUpload: React.FC<FileUploadProps> = ({
  accept = 'image/*,.pdf,.doc,.docx',
  maxSizeMB = 5,
  multiple = false,
  uploadUrl,
  onFilesSelected,
  onUploadSuccess,
  onUploadError,
}) => {
  const {
    selectedFiles,
    previews,
    isUploading,
    message,
    error,
    inputRef,
    handleFileChange,
    handleUpload,
    handleRemove,
  } = useFileUpload({
    uploadUrl,
    accept,
    maxSizeMB,
    multiple,
    onFilesSelected,
    onUploadSuccess,
    onUploadError,
  });

  // Extra synchronous guard local to this component's upload button.
  const uploadingRef = useRef(false);

  const onUploadClick = async () => {
    if (selectedFiles.length === 0) {
      return;
    }

    if (uploadingRef.current) return;
    uploadingRef.current = true;

    try {
      await handleUpload();
    } finally {
      uploadingRef.current = false;
    }
  };

  return (
    <div>
      <label htmlFor="file-upload-input">Select {multiple ? 'files' : 'a file'}</label>
      <input
        id="file-upload-input"
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        aria-describedby="file-upload-error file-upload-status"
        aria-invalid={Boolean(error)}
        onChange={handleFileChange}
      />
      {error && (
        <p id="file-upload-error" role="alert" style={{ color: 'red' }}>
          {error}
        </p>
      )}
      {message && <p id="file-upload-status" role="status">{message}</p>}
      {selectedFiles.map((item, index) => (
        <div key={`${item.name}-${index}`}>
          {previews[index] && (
            <img
              src={previews[index]}
              alt="preview"
              style={{ width: 100, height: 100, objectFit: 'cover' }}
            />
          )}
        </div>
      ))}
      {selectedFiles.length > 0 && (
        <>
          <button type="button" onClick={handleRemove} disabled={isUploading}>
            {multiple ? 'Remove all' : 'Remove'}
          </button>
          {uploadUrl && (
            <button
              type="button"
              onClick={onUploadClick}
              disabled={isUploading || uploadingRef.current}
              aria-busy={isUploading}
            >
              {isUploading ? 'Uploading...' : 'Upload'}
            </button>
          )}
        </>
      )}
    </div>
  );
};
