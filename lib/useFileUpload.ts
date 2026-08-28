import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Shared file-upload hook used by every upload surface in this repo
 * (`Login.tsx` and `components/FileUpload.tsx`).
 *
 * It centralises the three behaviours the bounty contracts require:
 *   1. Synchronous client-side validation against a max size (and accept list).
 *   2. A multipart (`FormData`) POST built from raw `File` objects — never JSON.
 *   3. A re-entrancy guard plus an `AbortController` so an unmount mid-flight
 *      is cancelled cleanly and `AbortError` is swallowed.
 */

export interface UseFileUploadOptions {
  /** Upload endpoint. Resolved at call time so it can come from config/env. */
  uploadUrl?: string;
  /** Comma separated accept list, e.g. `image/*,.pdf`. */
  accept?: string;
  /** Maximum allowed file size in megabytes. */
  maxSizeMB?: number;
  /** Allow selecting more than one file. */
  multiple?: boolean;
  /** Reset the selection after a successful upload. */
  clearOnSuccess?: boolean;
  successMessage?: string;
  emptySelectionMessage?: string;
  onFilesSelected?: (files: File[]) => void;
  onUploadSuccess?: () => void;
  onUploadError?: (message: string) => void;
}

export interface UseFileUploadResult {
  /** The first selected file (or `null` when nothing is chosen). */
  file: File | null;
  selectedFiles: File[];
  previews: string[];
  isUploading: boolean;
  message: string | null;
  error: string | null;
  inputRef: React.RefObject<HTMLInputElement>;
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleUpload: () => Promise<void>;
  handleRemove: () => void;
}

/** Returns true when `file` is allowed by the (optional) accept list. */
const isAcceptedFile = (file: File, accept?: string): boolean => {
  if (!accept || accept.trim() === '') {
    return true;
  }

  const fileName = file.name.toLowerCase();
  const fileType = file.type.toLowerCase();

  return accept.split(',').some((rawToken) => {
    const token = rawToken.trim().toLowerCase();

    if (token.startsWith('.')) {
      return fileName.endsWith(token);
    }

    if (token.endsWith('/*')) {
      return fileType.startsWith(token.slice(0, -1));
    }

    return fileType === token;
  });
};

export const useFileUpload = ({
  uploadUrl,
  accept,
  maxSizeMB = 5,
  multiple = false,
  clearOnSuccess = false,
  successMessage = 'Upload successful!',
  emptySelectionMessage = 'Please select a file before uploading.',
  onFilesSelected,
  onUploadSuccess,
  onUploadError,
}: UseFileUploadOptions): UseFileUploadResult => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  // Re-entrancy guard shared with the consuming component. The component may use
  // its own ref too, but this one protects the hook's own `handleUpload`.
  const uploadingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const previewsRef = useRef<string[]>([]);

  /** Drop every preview URL we created and clear the <input> value. */
  const clearSelection = useCallback(() => {
    previewsRef.current.forEach((url) => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    });
    previewsRef.current = [];
    setSelectedFiles([]);
    setPreviews([]);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }, []);

  /** Validate + store a batch of files, honouring the shared validation contract. */
  const selectFiles = useCallback(
    (files: File[]) => {
      const maxBytes = maxSizeMB * 1024 * 1024;
      const validFiles: File[] = [];
      const invalidFileNames: string[] = [];

      // Exactly one validation loop over `files`, per the shared contract.
      for (const file of files) {
        if (file.size > maxBytes) {
          invalidFileNames.push(file.name);
          continue;
        }

        if (!isAcceptedFile(file, accept)) {
          continue;
        }

        validFiles.push(file);
      }

      setMessage(null);

      if (validFiles.length === 0) {
        setError(
          invalidFileNames.length > 0
            ? `File${invalidFileNames.length === 1 ? '' : 's'} "${invalidFileNames.join(
                ', ',
              )}" exceed${invalidFileNames.length === 1 ? 's' : ''} ${maxSizeMB}MB limit.`
            : 'No valid files selected.',
        );
        clearSelection();
        return;
      }

      setError(
        invalidFileNames.length > 0
          ? `Skipped oversized file${invalidFileNames.length === 1 ? '' : 's'}: ${invalidFileNames.join(
              ', ',
            )}.`
          : null,
      );

      const nextPreviews = validFiles.map((file) =>
        file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
      );

      setSelectedFiles(validFiles);
      previewsRef.current = nextPreviews;
      setPreviews(nextPreviews);
      onFilesSelected?.(validFiles);
    },
    [accept, clearSelection, maxSizeMB, multiple, onFilesSelected],
  );

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      selectFiles(Array.from(event.target.files ?? []));
    },
    [selectFiles],
  );

  const handleUpload = useCallback(async () => {
    const endpoint = (uploadUrl ?? '').trim();

    if (!endpoint) {
      setError('Upload URL is not configured.');
      return;
    }

    if (selectedFiles.length === 0) {
      setError(emptySelectionMessage);
      return;
    }

    // Synchronous guard so a fast double-click cannot start two uploads.
    if (uploadingRef.current) {
      return;
    }
    uploadingRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsUploading(true);
    setMessage(null);
    setError(null);

    try {
      const formData = new FormData();
      const fieldName = multiple ? 'files' : 'file';

      for (const file of selectedFiles) {
        formData.append(fieldName, file, file.name);
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Upload failed with status ${response.status}`);
      }

      if (isMountedRef.current) {
        setMessage(successMessage);
        if (clearOnSuccess) {
          clearSelection();
        }
        onUploadSuccess?.();
      }
    } catch (uploadError) {
      // An aborted request is expected on unmount; treat it as a no-op.
      if (uploadError instanceof Error && uploadError.name === 'AbortError') {
        return;
      }

      if (!isMountedRef.current) {
        return;
      }

      const uploadErrorMessage =
        uploadError instanceof Error ? uploadError.message : 'Upload failed.';
      setError(uploadErrorMessage);
      onUploadError?.(uploadErrorMessage);
      console.error('Upload error:', uploadError);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        uploadingRef.current = false;
        if (isMountedRef.current) {
          setIsUploading(false);
        }
      }
    }
  }, [
    clearOnSuccess,
    emptySelectionMessage,
    multiple,
    onUploadError,
    onUploadSuccess,
    clearSelection,
    selectedFiles,
    successMessage,
    uploadUrl,
  ]);

  const handleRemove = useCallback(() => {
    clearSelection();
    setError(null);
    setMessage(null);
  }, [clearSelection]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      uploadingRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      previewsRef.current.forEach((url) => {
        if (url) {
          URL.revokeObjectURL(url);
        }
      });
      previewsRef.current = [];
    };
  }, []);

  return {
    file: selectedFiles[0] ?? null,
    selectedFiles,
    previews,
    isUploading,
    message,
    error,
    inputRef,
    handleFileChange,
    handleUpload,
    handleRemove,
  };
};
