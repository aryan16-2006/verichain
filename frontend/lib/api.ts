const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";

async function fetchJson(endpoint: string, options: RequestInit = {}): Promise<any> {
  const url = `${BACKEND_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export async function getNonce(address: string): Promise<string> {
  const res = await fetchJson("/auth/nonce", {
    method: "POST",
    body: JSON.stringify({ address }),
  });
  return res.nonce;
}

export async function verifySIWE(address: string, message: string, signature: string): Promise<string> {
  const res = await fetchJson("/auth/verify", {
    method: "POST",
    body: JSON.stringify({ address, message, signature }),
  });
  return res.access_token;
}

export interface CredentialInput {
  commitment: string;
  signature: string;
  type: string; // Degree, Internship, Certification, Skill
  student_name: string;
  enrollment_number: string;
  university_name: string;
  degree: string;
  major: string;
  cgpa: number;
  passing_year: number;
  issuer_address: string;
}

export async function issueCredential(
  token: string,
  input: CredentialInput
): Promise<{ commitment: string; msg: string }> {
  return await fetchJson("/credentials/issue", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify(input)
  });
}

export async function uploadOCRFile(file: File): Promise<{
  type: string;
  extracted: {
    student_name: string;
    enrollment_number: string;
    university_name: string;
    degree: string;
    major: string;
    cgpa: number;
    passing_year: number;
    issuer_address: string;
  };
  confidence: Record<string, number>;
}> {
  const formData = new FormData();
  formData.append("file", file);
  
  const url = `${BACKEND_URL}/credentials/ocr-upload`;
  const response = await fetch(url, {
    method: "POST",
    body: formData,
    // Note: Do NOT set Content-Type header when uploading FormData in browser
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `HTTP error! status: ${response.status}`);
  }

  return response.json();
}

export async function verifyCredential(
  verifierName: string,
  studentName: string,
  enrollmentNumber: string,
  universityName: string,
  degree: string,
  major: string,
  cgpa: number,
  passingYear: number,
  issuerAddress: string
): Promise<{
  status: string;
  result: string;
  commitment: string;
  signature: string | null;
  issuer_address: string;
}> {
  return await fetchJson("/credentials/verify", {
    method: "POST",
    body: JSON.stringify({
      student_name: studentName,
      enrollment_number: enrollmentNumber,
      university_name: universityName,
      degree,
      major,
      cgpa,
      passing_year: passingYear,
      issuer_address: issuerAddress,
      verifier_name: verifierName
    })
  });
}

export async function bulkVerifyCredentials(
  verifierName: string,
  credentials: any[]
): Promise<{
  verifier: string;
  total_processed: number;
  results: any[];
}> {
  return await fetchJson("/credentials/bulk-verify", {
    method: "POST",
    body: JSON.stringify({
      verifier_name: verifierName,
      credentials
    })
  });
}

export async function verifyAttestedRange(
  commitment: string,
  threshold: number
): Promise<{
  verification_mode: string;
  commitment: string;
  threshold: number;
  condition_met: boolean;
  assertion: string;
  signature: string;
  signer_address: string;
  issued_at: string;
}> {
  return await fetchJson("/credentials/verify-attested", {
    method: "POST",
    body: JSON.stringify({
      commitment,
      threshold
    })
  });
}

export async function revokeCredentialInDB(
  token: string,
  commitment: string,
  reason: string
): Promise<{ status: string; msg: string }> {
  return await fetchJson("/credentials/revoke", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({
      commitment,
      reason
    })
  });
}

export async function getCredentialFromDB(commitment: string): Promise<CredentialInput> {
  return await fetchJson(`/credentials/get/${commitment}`);
}

export async function getStudentCredentials(address: string): Promise<{
  student_address: string;
  credentials: CredentialInput[];
}> {
  return await fetchJson(`/credentials/student/${address}`);
}

export async function createConsentRequest(
  studentAddress: string,
  recruiterName: string,
  recruiterAddress: string
): Promise<{ status: string; request_id: number }> {
  return await fetchJson("/credentials/consent/create", {
    method: "POST",
    body: JSON.stringify({
      student_address: studentAddress,
      recruiter_name: recruiterName,
      recruiter_address: recruiterAddress
    })
  });
}

export async function actionConsentRequest(
  requestId: number,
  status: "Approved" | "Rejected"
): Promise<{ status: string; request_status: string }> {
  return await fetchJson("/credentials/consent/action", {
    method: "POST",
    body: JSON.stringify({
      request_id: requestId,
      status
    })
  });
}

export async function getConsentRequests(address: string): Promise<any[]> {
  return await fetchJson(`/credentials/consent/list/${address}`);
}

export async function getNotifications(address: string): Promise<any[]> {
  return await fetchJson(`/credentials/notifications/${address}`);
}

export async function getAuditLogs(): Promise<any[]> {
  return await fetchJson("/credentials/audit-logs");
}

export async function getStudentProfile(address: string): Promise<{
  address: string;
  visibility: "Public" | "Private";
  blocked_companies: string[];
}> {
  return await fetchJson(`/credentials/profile/${address}`);
}

export async function updateStudentProfile(
  address: string,
  visibility: string,
  blockedCompanies: string[]
): Promise<{ status: string; visibility: string }> {
  return await fetchJson("/credentials/profile/update", {
    method: "POST",
    body: JSON.stringify({
      address,
      visibility,
      blocked_companies: blockedCompanies
    })
  });
}
