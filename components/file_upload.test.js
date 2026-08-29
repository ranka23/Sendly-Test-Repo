const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const { assertValidationContract } = require('./file_upload_contract.cjs');

const source = readFileSync('components/FileUpload.tsx', 'utf8');
const hookSource = readFileSync('lib/useFileUpload.ts', 'utf8');

test('FileUpload follows the shared file validation contract', () => {
  // Validation logic lives in the shared hook; the component is a thin wrapper.
  assertValidationContract(hookSource);
});

test('FileUpload uploads with multipart FormData when uploadUrl is set', () => {
  assert.match(hookSource, /new\s+FormData\s*\(/);
  assert.match(hookSource, /\.append\(\s*fieldName/);
  assert.doesNotMatch(hookSource, /JSON\.stringify/);
  assert.doesNotMatch(hookSource, /Content-Type['"]?\s*:\s*['"]application\/json/);
});

test('FileUpload guards empty uploads and in-flight submissions', () => {
  assert.match(source, /if\s*\(\s*selectedFiles\.length === 0\s*\)/);
  assert.match(source, /disabled=\{isUploading \|\| uploadingRef\.current\}/);
  assert.match(source, /const uploadingRef = useRef\(false\)/);
  assert.match(
    source,
    /if \(uploadingRef\.current\)[\s\S]*?return;[\s\S]*?uploadingRef\.current = true;/,
  );
  assert.match(source, /finally \{[\s\S]*uploadingRef\.current = false;/);
});
