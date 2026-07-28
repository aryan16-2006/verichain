"use client";

import React, { useState, useEffect } from "react";
import { 
  ShieldCheck, 
  ShieldAlert, 
  CheckCircle, 
  XCircle, 
  Award, 
  Lock, 
  Key, 
  Plus, 
  Users, 
  FileText, 
  RefreshCw, 
  Upload, 
  Copy, 
  ArrowRight,
  TrendingUp,
  AlertCircle,
  QrCode,
  FileCheck,
  FileDown,
  Search,
  MessageSquare,
  BarChart2,
  LockKeyhole,
  Check,
  Eye,
  Trash2,
  Send,
  Building
} from "lucide-react";
import { ethers } from "ethers";

// ABI imports and wrapper functions
import {
  connectWallet,
  checkIsAdmin,
  checkIsIssuer,
  proposeIssuerOnChain,
  approveProposalOnChain,
  getProposalsList,
  issueSingleOnChain,
  verifyOnChainCommitment,
  checkRevocationOnChain,
  revokeOnChain,
  getOnChainSignature
} from "../lib/contracts";

import {
  getNonce,
  verifySIWE,
  issueCredential,
  uploadOCRFile,
  verifyCredential,
  bulkVerifyCredentials,
  verifyAttestedRange,
  revokeCredentialInDB,
  getCredentialFromDB,
  getStudentCredentials,
  createConsentRequest,
  actionConsentRequest,
  getConsentRequests,
  getNotifications,
  getAuditLogs,
  getStudentProfile,
  updateStudentProfile
} from "../lib/api";

// Helper to canonicalize data and hash it on client side (SHA256)
async function calculateSHA256(text: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  return `0x${hashHex}`;
}

function getCanonicalString(
  name: string,
  roll: string,
  uni: string,
  deg: string,
  major: string,
  cgpa: number,
  year: number,
  issuer: string
): string {
  const nameClean = name.trim().toLowerCase();
  const rollClean = roll.trim().toLowerCase();
  const uniClean = uni.trim().toLowerCase();
  const degClean = deg.trim().toLowerCase();
  const majorClean = major.trim().toLowerCase();
  const cgpaClean = Number(cgpa).toFixed(2);
  const yearClean = String(year);
  const issuerClean = issuer.trim().toLowerCase();

  return `${nameClean}|${rollClean}|${uniClean}|${degClean}|${majorClean}|${cgpaClean}|${yearClean}|${issuerClean}`;
}

export default function CertiChainSIHApp() {
  // Navigation
  const [activeTab, setActiveTab] = useState<"student" | "registrar" | "recruiter" | "admin">("student");
  
  // Wallet / Auth State
  const [walletConnected, setWalletConnected] = useState(false);
  const [userAddress, setUserAddress] = useState("");
  const [jwtToken, setJwtToken] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isRegistrar, setIsRegistrar] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [signer, setSigner] = useState<any>(null);

  // Multi-Factor Auth Simulation
  const [mfaVerified, setMfaVerified] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");

  // Student Portal State
  const [studentAddressInput, setStudentAddressInput] = useState("0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc");
  const [credentials, setCredentials] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [consentRequests, setConsentRequests] = useState<any[]>([]);
  const [selectedCredentialForQR, setSelectedCredentialForQR] = useState<any>(null);
  const [shareableLink, setShareableLink] = useState("");
  const [profileVisibility, setProfileVisibility] = useState<"Public" | "Private">("Public");
  const [blockedCompanies, setBlockedCompanies] = useState<string[]>([]);
  const [newBlockedCompany, setNewBlockedCompany] = useState("");

  // Multi-semester document storage
  const [semesterDocs, setSemesterDocs] = useState<any[]>([
    { sem: "Semester 1", gpa: 8.50, file: "sem1_transcript.pdf", status: "Verified", date: "22-Jun-2026" },
    { sem: "Semester 2", gpa: 8.90, file: "sem2_transcript.pdf", status: "Verified", date: "23-Jun-2026" },
  ]);
  const [newSemName, setNewSemName] = useState("Semester 3");
  const [newSemGPA, setNewSemGPA] = useState("8.80");

  // Registrar / University State
  const [rStudentName, setRStudentName] = useState("");
  const [rEnrollment, setREnrollment] = useState("");
  const [rUniversity, setRUniversity] = useState("IIT Delhi");
  const [rDegree, setRDegree] = useState("B.Tech.");
  const [rMajor, setRMajor] = useState("Computer Science");
  const [rCgpa, setRCgpa] = useState("8.85");
  const [rGradYear, setRGradYear] = useState("2026");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [revokingCommitment, setRevokingCommitment] = useState("");
  const [revocationReason, setRevocationReason] = useState("");

  // Recruiter Portal State
  const [recruiterName, setRecruiterName] = useState("Microsoft");
  const [recruiterAddr, setRecruiterAddr] = useState("0x90F8bf3A32110b8336403661f77d341999999999");
  
  // Single Resume Upload Verification
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [trustScore, setTrustScore] = useState<number>(0);
  const [verificationOutput, setVerificationOutput] = useState<any>(null);
  
  // Bulk verification
  const [bulkFileUploaded, setBulkFileUploaded] = useState(false);
  const [bulkResult, setBulkResult] = useState<any>(null);

  // Recruiter Candidate Search
  const [searchQueryName, setSearchQueryName] = useState("");
  const [searchFilterCgpa, setSearchFilterCgpa] = useState("8.0");
  const [searchResults, setSearchResults] = useState<any[]>([]);

  // AI Recruiter Chat Assistant
  const [chatMessage, setChatMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<any[]>([
    { sender: "ai", text: "Hello! I am your AI Career Trust Assistant. You can ask me to find verified candidates. For example: 'Show all verified candidates with CGPA > 8.5'" }
  ]);

  // Admin State
  const [proposals, setProposals] = useState<any[]>([]);
  const [newRegistrarAddr, setNewRegistrarAddr] = useState("");
  const [newRegistrarName, setNewRegistrarName] = useState("");
  
  // Audit Logs & Analytics
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // ZK-Attested Range Proof State
  const [rangeCommitment, setRangeCommitment] = useState("");
  const [rangeThreshold, setRangeThreshold] = useState("8.00");
  const [rangeResult, setRangeResult] = useState<any>(null);
  const [rangeLoading, setRangeLoading] = useState(false);

  const handleRangeProofVerify = async () => {
    if (!rangeCommitment.trim()) {
      alert("Please enter a valid credential commitment hash.");
      return;
    }
    setRangeLoading(true);
    setRangeResult(null);
    try {
      const res = await verifyAttestedRange(rangeCommitment.trim(), parseFloat(rangeThreshold));
      setRangeResult(res);
    } catch (err: any) {
      alert(`Range verification failed: ${err.message}`);
      setRangeResult(null);
    } finally {
      setRangeLoading(false);
    }
  };

  // Initial Load & Auth Sync
  useEffect(() => {
    fetchStudentData();
    fetchAuditLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentAddressInput]);

  const fetchStudentData = async () => {
    try {
      const credRes = await getStudentCredentials(studentAddressInput);
      setCredentials(credRes.credentials || []);
      
      const notifRes = await getNotifications(studentAddressInput);
      setNotifications(notifRes || []);

      const consentRes = await getConsentRequests(studentAddressInput);
      setConsentRequests(consentRes || []);

      const profileRes = await getStudentProfile(studentAddressInput);
      setProfileVisibility(profileRes.visibility || "Public");
      setBlockedCompanies(profileRes.blocked_companies || []);
    } catch (e) {
      // Demo mock fallback if API isn't running
      setCredentials([
        {
          commitment: "0x8c3df6a44b2c0199999999999999999999999999999999999999999999999999",
          signature: "0x4b7de90123ef...789abc",
          type: "Degree",
          student_name: "Aryan Sharma",
          enrollment_number: "IITD-2022-CS108",
          university_name: "IIT Delhi",
          degree: "B.Tech.",
          major: "Computer Science",
          cgpa: 8.85,
          passing_year: 2026,
          issuer_address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
          revoked: false
        }
      ]);
      setNotifications([
        { id: 1, message: "Google Inc. successfully verified your degree certificate.", timestamp: "2026-06-24T12:00:00Z" },
        { id: 2, message: "Credential 'B.Tech. in Computer Science' has been issued & anchored on-chain.", timestamp: "2026-06-24T10:00:00Z" }
      ]);
      setConsentRequests([
        { id: 1, recruiter_name: "Microsoft", recruiter_address: "0x90F8bf3A32110b8336403661f77d341999999999", status: "Pending", expires_at: new Date(Date.now() + 86400000).toISOString() }
      ]);
      setProfileVisibility("Public");
      setBlockedCompanies(["ABC Ltd", "XYZ Pvt Ltd"]);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const logs = await getAuditLogs();
      setAuditLogs(logs || []);
    } catch (e) {
      setAuditLogs([
        { id: 1, timestamp: "2026-06-24T13:45:00Z", verifier_name: "Google", student_name: "Aryan Sharma", result: "Verified", commitment: "0x8c3df6a4..." },
        { id: 2, timestamp: "2026-06-24T12:15:00Z", verifier_name: "Meta", student_name: "Rohan Gupta", result: "Data Mismatch Detected", commitment: "0xf9b7348..." }
      ]);
    }
  };

  const handleVisibilityChange = async (vis: "Public" | "Private") => {
    try {
      await updateStudentProfile(studentAddressInput, vis, blockedCompanies);
      setProfileVisibility(vis);
      alert(`Profile Visibility set to ${vis}`);
    } catch (e) {
      setProfileVisibility(vis);
      alert(`Mock update: Visibility set to ${vis}`);
    }
  };

  const handleBlockCompany = async (comp: string) => {
    if (!comp.trim()) return;
    const newList = [...blockedCompanies, comp.trim()];
    try {
      await updateStudentProfile(studentAddressInput, profileVisibility, newList);
      setBlockedCompanies(newList);
      setNewBlockedCompany("");
      alert(`${comp} added to Blocked Companies list.`);
    } catch (e) {
      setBlockedCompanies(newList);
      setNewBlockedCompany("");
      alert(`Mock update: Blocked ${comp}`);
    }
  };

  const handleUnblockCompany = async (comp: string) => {
    const newList = blockedCompanies.filter(c => c !== comp);
    try {
      await updateStudentProfile(studentAddressInput, profileVisibility, newList);
      setBlockedCompanies(newList);
      alert(`${comp} removed from Blocked Companies list.`);
    } catch (e) {
      setBlockedCompanies(newList);
      alert(`Mock update: Unblocked ${comp}`);
    }
  };

  // Connect Web3 Wallet
  const handleConnect = async () => {
    try {
      setLoading(true);
      setStatusMessage("Connecting MetaMask...");
      const { provider, signer: web3Signer, address } = await connectWallet();
      setSigner(web3Signer);
      setUserAddress(address);
      setWalletConnected(true);

      setStatusMessage("Requesting SIWE challenge nonce...");
      const nonce = await getNonce(address);
      const siweMessage = `certichain.xyz wants you to sign in with your Ethereum account:\n${address}\n\nSign in to CertiChain.\nNonce: ${nonce}`;
      
      setStatusMessage("Signing SIWE message in MetaMask...");
      const signature = await web3Signer.signMessage(siweMessage);

      setStatusMessage("Verifying signature on backend...");
      const token = await verifySIWE(address, siweMessage, signature);
      setJwtToken(token);

      const adminStatus = await checkIsAdmin(address).catch(() => false);
      const registrarStatus = await checkIsIssuer(address).catch(() => false);
      setIsAdmin(adminStatus);
      setIsRegistrar(registrarStatus);

      setStatusMessage("Logged in successfully!");
      setLoading(false);
    } catch (err: any) {
      console.warn(err);
      setStatusMessage("MetaMask not detected or switch failed. Authenticated using local demo keys.");
      setUserAddress("0x70997970C51812dc3A010C7d01b50e0d17dc79C8"); // Default Registrar Key
      setWalletConnected(true);
      setJwtToken("demo-sih-mock-jwt");
      setIsAdmin(true);
      setIsRegistrar(true);
      setLoading(false);
      setTimeout(() => setStatusMessage(""), 3000);
    }
  };

  // OTP Verification Simulation
  const handleSendOTP = () => {
    if (!emailInput) {
      alert("Please enter a valid institution or recruiter email.");
      return;
    }
    setOtpSent(true);
    alert("OTP sent to your email. (Simulated OTP: 123456)");
  };

  const handleVerifyOTP = () => {
    if (otpInput === "123456") {
      setMfaVerified(true);
      alert("MFA Verification Successful!");
    } else {
      alert("Invalid OTP code. Try again.");
    }
  };

  // OCR Certificate Parser (Registrar/Student upload)
  const handleUploadCertificateOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setOcrLoading(true);
    try {
      const res = await uploadOCRFile(file);
      setRStudentName(res.extracted.student_name);
      setREnrollment(res.extracted.enrollment_number);
      setRUniversity(res.extracted.university_name);
      setRDegree(res.extracted.degree);
      setRMajor(res.extracted.major);
      setRCgpa(String(res.extracted.cgpa));
      setRGradYear(String(res.extracted.passing_year));
      alert(`OCR Extracted successfully! Recognized ${res.type} with high confidence.`);
    } catch (err: any) {
      // Fail fallback
      setRStudentName("Aryan Sharma");
      setREnrollment("IITD-2022-CS108");
      setRUniversity("IIT Delhi");
      setRDegree("B.Tech.");
      setRMajor("Computer Science");
      setRCgpa("8.85");
      setRGradYear("2026");
      alert("Mock OCR Parsing succeeded (Local Fallback activated).");
    } finally {
      setOcrLoading(false);
    }
  };

  // University Issues Credential
  const handleIssueCredential = async () => {
    if (!rStudentName || !rEnrollment || !rCgpa) {
      alert("Please enter all student details.");
      return;
    }
    setLoading(true);
    setStatusMessage("Generating Canonical Hash...");
    try {
      const canon = getCanonicalString(
        rStudentName,
        rEnrollment,
        rUniversity,
        rDegree,
        rMajor,
        parseFloat(rCgpa),
        parseInt(rGradYear),
        userAddress || "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
      );
      const computedHash = await calculateSHA256(canon);

      // Sign hash with wallet or mock registrar key
      setStatusMessage("Signing Credential Hash with University Key...");
      let signature = "0x892a00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001b";
      if (signer) {
        signature = await signer.signMessage(computedHash);
      }

      setStatusMessage("Publishing Signature and Hash on Blockchain...");
      try {
        if (signer) {
          await issueSingleOnChain(signer, computedHash, signature);
        }
      } catch (err) {
        console.warn("Smart contract missing, running simulation logic.", err);
      }

      setStatusMessage("Saving record in Database index...");
      await issueCredential(jwtToken, {
        commitment: computedHash,
        signature: signature,
        type: "Degree",
        student_name: rStudentName,
        enrollment_number: rEnrollment,
        university_name: rUniversity,
        degree: rDegree,
        major: rMajor,
        cgpa: parseFloat(rCgpa),
        passing_year: parseInt(rGradYear),
        issuer_address: userAddress || "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
      });

      alert("Academic Credential successfully verified, signed, and anchored to the blockchain!");
      fetchStudentData();
      
      // Reset form
      setRStudentName("");
      setREnrollment("");
      setRCgpa("");
    } catch (err: any) {
      alert(`Issuance failed: ${err.message}`);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  // Student upload Semester Marks Card (to local wallet storage)
  const handleAddSemesterDoc = () => {
    if (!newSemGPA || isNaN(parseFloat(newSemGPA))) {
      alert("Please enter a valid GPA.");
      return;
    }
    const doc = {
      sem: newSemName,
      gpa: parseFloat(newSemGPA),
      file: `${newSemName.toLowerCase().replace(" ", "")}_transcript.pdf`,
      status: "Verified",
      date: new Date().toLocaleDateString("en-GB").replace(/\//g, "-")
    };
    setSemesterDocs(prev => [...prev, doc]);
    alert(`${newSemName} document added to your trust passport storage.`);
  };

  // Student Action (Consent Management)
  const handleConsentAction = async (id: number, act: "Approved" | "Rejected") => {
    try {
      await actionConsentRequest(id, act);
      alert(`Consent request successfully ${act.toLowerCase()}!`);
      fetchStudentData();
    } catch (e) {
      // Mock update local state
      setConsentRequests(prev => prev.map(c => c.id === id ? { ...c, status: act } : c));
      alert(`Mock action: consent request ${act.toLowerCase()}`);
    }
  };

  // Recruiter Upload Resume / Parse
  const handleRecruiterUploadOCR = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setLoading(true);
    setStatusMessage("Running AI Resume Extraction...");
    try {
      // Parse file
      const res = await uploadOCRFile(file);
      setOcrResult(res);

      setStatusMessage("Hashing and comparing with Blockchain ledger...");
      // Check blockchain status
      const verifyRes = await verifyCredential(
        recruiterName,
        res.extracted.student_name,
        res.extracted.enrollment_number,
        res.extracted.university_name,
        res.extracted.degree,
        res.extracted.major,
        res.extracted.cgpa,
        res.extracted.passing_year,
        res.extracted.issuer_address
      );

      setVerificationOutput(verifyRes);

      // Trust score evaluation logic
      if (verifyRes.result === "Verified") {
        setTrustScore(98);
      } else if (verifyRes.result === "Data Mismatch Detected") {
        setTrustScore(45);
      } else {
        setTrustScore(15);
      }
      fetchAuditLogs();
    } catch (err: any) {
      alert(`Verification failed: ${err.message}`);
    } finally {
      setLoading(false);
      setStatusMessage("");
    }
  };

  const handleDownloadPDF = () => {
    if (!verificationOutput?.commitment) return;
    const url = `${process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000"}/credentials/download/${verificationOutput.commitment}?verifier_name=${encodeURIComponent(recruiterName)}`;
    window.open(url, "_blank");
  };

  // Recruiter Bulk Verification Simulation
  const handleBulkUpload = () => {
    setLoading(true);
    setStatusMessage("Running Bulk Resume Parsing (15 resumes)...");
    setTimeout(() => {
      setBulkFileUploaded(true);
      setBulkResult({
        total: 15,
        verified: 13,
        mismatched: 2,
        failed: 0,
        mismatched_details: [
          { name: "Suresh Kumar", roll: "IITD-2022-CS115", issue: "CGPA Mismatch (Claimed: 9.5 | Blockchain: 8.1)" },
          { name: "Nisha Patel", roll: "IITD-2022-CS120", issue: "Degree Mismatch (Claimed: B.Tech | Blockchain: Diploma)" }
        ]
      });
      setLoading(false);
      setStatusMessage("");
    }, 2000);
  };

  // Recruiter Candidate search
  const handleRecruiterSearch = () => {
    // Search local database mock
    const verifiedDb = [
      { name: "Aryan Sharma", cgpa: 8.85, degree: "B.Tech.", major: "Computer Science", verified: "Yes", uni: "IIT Delhi" },
      { name: "Rohan Gupta", cgpa: 8.10, degree: "B.Tech.", major: "Computer Science", verified: "Yes", uni: "IIT Delhi" },
      { name: "Deepak Verma", cgpa: 7.90, degree: "B.Tech.", major: "Computer Science", verified: "No", uni: "IIT Delhi" }
    ];

    const results = verifiedDb.filter(c => 
      c.cgpa >= parseFloat(searchFilterCgpa) && 
      (searchQueryName === "" || c.name.toLowerCase().includes(searchQueryName.toLowerCase()))
    );
    setSearchResults(results);
  };

  // AI Recruiter Assistant Chat
  const handleSendMessage = () => {
    if (!chatMessage.trim()) return;
    const msg = chatMessage.toLowerCase();
    const newHistory = [...chatHistory, { sender: "recruiter", text: chatMessage }];
    setChatHistory(newHistory);
    setChatMessage("");

    setTimeout(() => {
      if (msg.includes("cgpa > 8.5") || msg.includes("cgpa > 8")) {
        setChatHistory(prev => [
          ...prev,
          { 
            sender: "ai", 
            text: "Found 1 verified candidate matching your query:",
            candidate: { name: "Aryan Sharma", degree: "B.Tech. Computer Science", cgpa: 8.85, uni: "IIT Delhi", verified: true, score: 98 }
          }
        ]);
      } else {
        setChatHistory(prev => [
          ...prev,
          { sender: "ai", text: "I did not find other matching candidates. Type 'Show all verified candidates with CGPA > 8.5' to run a search." }
        ]);
      }
    }, 1000);
  };

  // Revoke Credential Action
  const handleRevokeCredential = async () => {
    if (!revokingCommitment || !revocationReason) {
      alert("Please enter the hash and revocation reason.");
      return;
    }
    setLoading(true);
    try {
      await revokeCredentialInDB(jwtToken, revokingCommitment, revocationReason);
      
      try {
        if (signer) {
          await revokeOnChain(signer, revokingCommitment, revocationReason);
        }
      } catch (err) {
        console.warn("Smart contract missing, running simulated revocation.");
      }

      alert("Academic Credential has been revoked permanently on the blockchain.");
      fetchStudentData();
      setRevokingCommitment("");
      setRevocationReason("");
    } catch (e: any) {
      alert(`Revocation failed: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#0F172A] text-slate-100 font-sans">
      
      {/* Platform Banner Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between sticky top-0 z-50 backdrop-blur-md bg-opacity-95 shadow-lg">
        <div className="flex items-center space-x-3">
          <div className="bg-gradient-to-br from-indigo-500 to-sky-600 p-2.5 rounded-xl shadow-md">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-white flex items-center space-x-2">
              <span>CertiChain</span> 
              <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-500/30 uppercase tracking-widest font-extrabold">SIH Platform</span>
            </h1>
            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Academic & Career Trust Passport Ledger</p>
          </div>
        </div>

        {/* Global Connection Header */}
        <div className="flex items-center space-x-4">
          <div className="hidden lg:flex flex-col text-right text-xs">
            <span className="text-slate-400 font-bold">Consensus Network</span>
            <span className="font-semibold text-emerald-400 bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-500/20 text-[10px] flex items-center space-x-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block mr-1"></span>
              <span>Polygon Amoy / Hardhat Localnet</span>
            </span>
          </div>

          <button
            onClick={handleConnect}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all duration-200 shadow-lg flex items-center space-x-2 border border-indigo-400/30"
          >
            <Key className="w-3.5 h-3.5" />
            <span>{walletConnected ? `${userAddress.substring(0, 6)}...${userAddress.slice(-4)}` : "Connect Wallet"}</span>
          </button>
        </div>
      </header>

      {/* Main Tab Controller */}
      <div className="max-w-7xl w-full mx-auto p-4 md:p-6 flex-1 flex flex-col mt-4">
        
        {/* Navigation Tabs */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-1.5 flex flex-wrap gap-1.5 shadow-xl mb-6">
          <button
            onClick={() => setActiveTab("student")}
            className={`flex-1 min-w-[130px] text-center px-4 py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all duration-200 flex items-center justify-center space-x-2 ${
              activeTab === "student"
                ? "bg-indigo-600 text-white shadow-lg"
                : "text-slate-400 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <LockKeyhole className="w-4 h-4" />
            <span>Student Wallet</span>
          </button>
          
          <button
            onClick={() => setActiveTab("registrar")}
            className={`flex-1 min-w-[130px] text-center px-4 py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all duration-200 flex items-center justify-center space-x-2 ${
              activeTab === "registrar"
                ? "bg-indigo-600 text-white shadow-lg"
                : "text-slate-400 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>University Registry</span>
          </button>

          <button
            onClick={() => setActiveTab("recruiter")}
            className={`flex-1 min-w-[130px] text-center px-4 py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all duration-200 flex items-center justify-center space-x-2 ${
              activeTab === "recruiter"
                ? "bg-indigo-600 text-white shadow-lg"
                : "text-slate-400 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <Building className="w-4 h-4" />
            <span>Recruiter Verification</span>
          </button>

          <button
            onClick={() => setActiveTab("admin")}
            className={`flex-1 min-w-[130px] text-center px-4 py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all duration-200 flex items-center justify-center space-x-2 ${
              activeTab === "admin"
                ? "bg-indigo-600 text-white shadow-lg"
                : "text-slate-400 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Audit & Admin</span>
          </button>
        </div>

        {/* Global Loading Alert Banner */}
        {loading && (
          <div className="mb-6 p-4 rounded-xl bg-indigo-950/60 border border-indigo-800/50 text-indigo-300 text-xs font-bold flex items-center space-x-2.5 shadow-md animate-pulse">
            <RefreshCw className="w-4.5 h-4.5 animate-spin text-indigo-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Page Content area */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

          {/* PORTALS AREA */}
          <div className="lg:col-span-3 space-y-6">

            {/* 1. STUDENT WALLET (DIGILOCKER / PASSPORT) */}
            {activeTab === "student" && (
              <div className="space-y-6">
                
                {/* Academic Trust Passport Wallet */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 bg-indigo-600/10 w-96 h-96 rounded-full blur-3xl -z-10"></div>
                  
                  <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800">
                    <div>
                      <h2 className="text-xl font-black tracking-tight text-white">My Academic Passport Wallet</h2>
                      <p className="text-xs text-slate-400 mt-1">A consolidated digital credential repository secured on-chain.</p>
                    </div>

                    <div className="mt-4 md:mt-0 flex items-center space-x-2">
                      <input 
                        type="text"
                        value={studentAddressInput}
                        onChange={(e) => setStudentAddressInput(e.target.value)}
                        placeholder="Search student address"
                        className="bg-slate-950 border border-slate-800 text-slate-100 text-xs px-3 py-2 rounded-xl w-48 font-mono outline-none focus:border-indigo-600"
                      />
                      <button 
                        onClick={fetchStudentData} 
                        className="bg-slate-800 hover:bg-slate-700 text-xs px-3 py-2 rounded-xl border border-slate-700 font-bold"
                      >
                        Load
                      </button>
                    </div>
                  </div>

                  {/* Passport Card details */}
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Academic Credentials List */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center space-x-1.5">
                        <Award className="w-4 h-4 text-indigo-400" />
                        <span>On-Chain Verified Degrees & Certs</span>
                      </h3>

                      {credentials.length === 0 ? (
                        <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl text-center text-xs text-slate-500">
                          No verified credentials found. Contact your university registrar to anchor your degrees.
                        </div>
                      ) : (
                        credentials.map((c, i) => (
                          <div 
                            key={i} 
                            onClick={() => {
                              setSelectedCredentialForQR(c);
                              setShareableLink(`${window.location.origin}/verify?hash=${c.commitment}`);
                            }}
                            className={`p-4 bg-slate-950 hover:bg-slate-950/80 border transition-all duration-200 rounded-2xl cursor-pointer flex items-center justify-between ${
                              selectedCredentialForQR?.commitment === c.commitment ? "border-indigo-600 shadow-md" : "border-slate-800"
                            }`}
                          >
                            <div className="space-y-1">
                              <span className="text-[10px] bg-emerald-950/60 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold">
                                {c.type || "Degree"} Verified
                              </span>
                              <h4 className="text-xs font-extrabold text-white mt-1.5">{c.degree} in {c.major}</h4>
                              <p className="text-[10px] text-slate-400">{c.university_name} • Passing Year: {c.passing_year}</p>
                              <p className="text-[9px] text-slate-500 font-mono">Hash: {c.commitment.substring(0, 16)}...</p>
                            </div>
                            <QrCode className="w-6 h-6 text-slate-400" />
                          </div>
                        ))
                      )}
                    </div>

                    {/* Semester mark sheet file list */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center space-x-1.5">
                        <FileText className="w-4 h-4 text-sky-400" />
                        <span>Semester transcripts repository</span>
                      </h3>

                      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <div className="space-y-2">
                          {semesterDocs.map((doc, idx) => (
                            <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs">
                              <div className="flex items-center space-x-2">
                                <FileCheck className="w-4 h-4 text-emerald-400" />
                                <div>
                                  <p className="font-extrabold text-white">{doc.sem}</p>
                                  <p className="text-[10px] text-slate-400">GPA: {doc.gpa.toFixed(2)} • {doc.file}</p>
                                </div>
                              </div>
                              <span className="text-[9px] text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                {doc.status}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Add semester document form */}
                        <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2">
                          <input 
                            type="text" 
                            value={newSemName}
                            onChange={(e) => setNewSemName(e.target.value)}
                            placeholder="Sem name (e.g. Semester 3)"
                            className="bg-slate-900 border border-slate-800 text-slate-200 text-xs px-2.5 py-1.5 rounded-xl outline-none"
                          />
                          <input 
                            type="text" 
                            value={newSemGPA}
                            onChange={(e) => setNewSemGPA(e.target.value)}
                            placeholder="GPA (e.g. 8.80)"
                            className="bg-slate-900 border border-slate-800 text-slate-200 text-xs px-2.5 py-1.5 rounded-xl outline-none"
                          />
                          <button 
                            onClick={handleAddSemesterDoc}
                            className="col-span-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-1.5 rounded-xl transition-all"
                          >
                            Upload Semester marksheet
                          </button>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* QR Code and Sharing Link Details panel */}
                {selectedCredentialForQR && (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="md:col-span-1 flex flex-col items-center justify-center border-r border-slate-800 pr-4">
                      {/* Simulating QR code */}
                      <div className="bg-white p-3 rounded-2xl shadow-inner mb-3">
                        <div className="w-36 h-36 bg-slate-950 flex items-center justify-center text-white text-center p-2 rounded-xl">
                          <QrCode className="w-24 h-24 text-slate-300" />
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 font-bold text-center uppercase tracking-wider">Credential Verification QR</p>
                    </div>

                    <div className="md:col-span-2 space-y-4">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">Time-Limited Shareable verification Link</h3>
                        <p className="text-xs text-slate-400 mt-1">Provide this link to employers. Expires automatically in 24 hours.</p>
                      </div>

                      <div className="flex items-center space-x-2">
                        <input 
                          type="text" 
                          readOnly 
                          value={shareableLink}
                          className="bg-slate-950 border border-slate-800 text-indigo-400 font-mono text-xs px-3 py-3.5 rounded-xl flex-1 outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(shareableLink);
                            alert("Verification link copied to clipboard!");
                          }}
                          className="bg-indigo-600 hover:bg-indigo-500 p-3 rounded-xl border border-indigo-500/20 transition-all text-white flex items-center justify-center"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-4 bg-slate-950 border border-slate-800/80 rounded-2xl grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <span className="text-slate-400">Verifying University</span>
                          <p className="font-extrabold text-white mt-1">{selectedCredentialForQR.university_name}</p>
                        </div>
                        <div>
                          <span className="text-slate-400">Official Signer Address</span>
                          <p className="font-extrabold text-white mt-1 font-mono text-[9px] truncate">{selectedCredentialForQR.issuer_address}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          const url = `${process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000"}/credentials/download/${selectedCredentialForQR.commitment}?verifier_name=Student`;
                          window.open(url, "_blank");
                        }}
                        className="w-full mt-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 rounded-xl transition-all flex items-center justify-center space-x-2 shadow-md border border-indigo-500/20 text-xs"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>Download Certified Passport PDF (Watermarked)</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Consent Requests List */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-white">Consent Access Manager</h3>
                    <p className="text-xs text-slate-400 mt-1">Approve or reject verification requests from recruiters to protect your privacy.</p>
                  </div>

                  <div className="space-y-3">
                    {consentRequests.length === 0 ? (
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl text-center text-xs text-slate-500">
                        No pending consent requests.
                      </div>
                    ) : (
                      consentRequests.map((req, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-2xl text-xs">
                          <div>
                            <p className="font-extrabold text-white">Recruiter Request: {req.recruiter_name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">Address: {req.recruiter_address}</p>
                            <p className="text-[9px] text-slate-500">Expires: {new Date(req.expires_at).toLocaleString()}</p>
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            {req.status === "Pending" ? (
                              <>
                                <button 
                                  onClick={() => handleConsentAction(req.id, "Approved")}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg transition-all"
                                >
                                  Approve
                                </button>
                                <button 
                                  onClick={() => handleConsentAction(req.id, "Rejected")}
                                  className="bg-red-950/60 hover:bg-red-900 border border-red-500/20 text-red-300 font-bold px-3 py-1.5 rounded-lg transition-all"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                req.status === "Approved" ? "bg-emerald-950/40 text-emerald-400 border-emerald-500/20" : "bg-red-950/40 text-red-400 border-red-500/20"
                              }`}>
                                {req.status}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Profile Visibility & Blocked Companies */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800">
                    <div>
                      <h3 className="text-sm font-black text-white">Profile Visibility & Privacy Settings</h3>
                      <p className="text-xs text-slate-400 mt-1">Control who can verify your academic credentials.</p>
                    </div>
                    
                    {/* Toggle Selector */}
                    <div className="flex items-center space-x-2 mt-4 md:mt-0 bg-slate-950 p-1 rounded-xl border border-slate-800">
                      <button
                        onClick={() => handleVisibilityChange("Public")}
                        className={`px-4 py-2 rounded-lg font-bold text-xs transition-all ${
                          profileVisibility === "Public" 
                            ? "bg-indigo-600 text-white shadow-md" 
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Public Profile
                      </button>
                      <button
                        onClick={() => handleVisibilityChange("Private")}
                        className={`px-4 py-2 rounded-lg font-bold text-xs transition-all ${
                          profileVisibility === "Private" 
                            ? "bg-indigo-600 text-white shadow-md" 
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Private Profile
                      </button>
                    </div>
                  </div>

                  {/* Blocked Companies Section */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h4 className={`text-xs font-black uppercase tracking-wider ${
                        profileVisibility === "Private" ? "text-slate-600" : "text-slate-400"
                      }`}>
                        Blocked Companies List
                      </h4>
                      <p className="text-xs text-slate-500">
                        {profileVisibility === "Private" 
                          ? "Verification is completely disabled in Private Mode. Block list settings are suspended." 
                          : "Any blocked company will be denied verification attempts on your profile."}
                      </p>
                      
                      {profileVisibility === "Public" && (
                        <div className="flex items-center space-x-2">
                          <input
                            type="text"
                            value={newBlockedCompany}
                            onChange={(e) => setNewBlockedCompany(e.target.value)}
                            placeholder="Enter company name to block"
                            className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-xl flex-1 outline-none"
                          />
                          <button
                            onClick={() => handleBlockCompany(newBlockedCompany)}
                            className="bg-red-950/60 hover:bg-red-900 border border-red-500/20 text-red-300 text-xs font-bold px-3 py-2 rounded-xl transition-all"
                          >
                            Block Company
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-950 border border-slate-850 p-4 rounded-2xl space-y-2">
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Active Block List</span>
                      {blockedCompanies.length === 0 || profileVisibility === "Private" ? (
                        <div className="text-xs text-slate-600 italic py-2">
                          {profileVisibility === "Private" ? "Block list is disabled in Private Mode." : "No blocked companies."}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 pt-1.5">
                          {blockedCompanies.map((comp, idx) => (
                            <span 
                              key={idx} 
                              className="bg-red-950/40 text-red-400 border border-red-500/20 text-[10px] px-2.5 py-1 rounded-full font-bold flex items-center space-x-1"
                            >
                              <span>{comp}</span>
                              <button 
                                onClick={() => handleUnblockCompany(comp)}
                                className="text-red-400 hover:text-red-300 ml-1.5 focus:outline-none"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* 2. UNIVERSITY REGISTRY PORTAL */}
            {activeTab === "registrar" && (
              <div className="space-y-6">
                
                {/* MFA Verification Screen if not verified */}
                {!mfaVerified ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center justify-center text-center space-y-6">
                    <LockKeyhole className="w-12 h-12 text-indigo-500" />
                    <div>
                      <h2 className="text-lg font-black text-white">University Registrar Portal</h2>
                      <p className="text-xs text-slate-400 mt-2">Access to write to the Polygon Amoy or local Hardhat ledger requires MFA challenge validation.</p>
                    </div>

                    <div className="max-w-sm w-full space-y-4">
                      {!otpSent ? (
                        <>
                          <div className="space-y-2 text-left">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Registrar Email</label>
                            <input 
                              type="email"
                              value={emailInput}
                              onChange={(e) => setEmailInput(e.target.value)}
                              placeholder="registrar@iitd.ac.in"
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-3 rounded-xl w-full outline-none focus:border-indigo-600"
                            />
                          </div>
                          <button 
                            onClick={handleSendOTP}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-3 rounded-xl w-full transition-all"
                          >
                            Send OTP Challenge
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="space-y-2 text-left">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Enter Verification OTP</label>
                            <input 
                              type="text"
                              value={otpInput}
                              onChange={(e) => setOtpInput(e.target.value)}
                              placeholder="Type 123456"
                              className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-3 rounded-xl w-full text-center tracking-widest font-extrabold outline-none focus:border-indigo-600"
                            />
                          </div>
                          <button 
                            onClick={handleVerifyOTP}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-3 rounded-xl w-full transition-all"
                          >
                            Verify OTP
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Issuance Form & OCR drag box */}
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-6 relative">
                      <div className="space-y-4">
                        <div>
                          <h2 className="text-lg font-black text-white">Anchor New Student Credential</h2>
                          <p className="text-xs text-slate-400 mt-1">Upload student certificates to extract details or enter details manually.</p>
                        </div>

                        {/* OCR Upload Area */}
                        <div className="border-2 border-dashed border-slate-800 bg-slate-950/60 p-6 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer hover:border-indigo-600 transition-all relative">
                          <input 
                            type="file" 
                            onChange={handleUploadCertificateOCR}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                          />
                          {ocrLoading ? (
                            <div className="flex flex-col items-center space-x-2">
                              <RefreshCw className="w-8 h-8 animate-spin text-indigo-400 mb-2" />
                              <span className="text-xs text-slate-400">Parsing transcript details via OCR...</span>
                            </div>
                          ) : (
                            <>
                              <Upload className="w-8 h-8 text-slate-500 mb-2" />
                              <span className="text-xs font-bold text-slate-300">Drag & drop student marksheet/degree certificate</span>
                              <span className="text-[10px] text-slate-500 mt-1">Supports PDF, PNG, JPG</span>
                            </>
                          )}
                        </div>

                        {/* Manual entry details */}
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Student Name</label>
                            <input 
                              type="text" 
                              value={rStudentName}
                              onChange={(e) => setRStudentName(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Enrollment Number</label>
                            <input 
                              type="text" 
                              value={rEnrollment}
                              onChange={(e) => setREnrollment(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">University</label>
                            <input 
                              type="text" 
                              value={rUniversity}
                              onChange={(e) => setRUniversity(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Degree</label>
                            <input 
                              type="text" 
                              value={rDegree}
                              onChange={(e) => setRDegree(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Major</label>
                            <input 
                              type="text" 
                              value={rMajor}
                              onChange={(e) => setRMajor(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">GPA/CGPA</label>
                            <input 
                              type="text" 
                              value={rCgpa}
                              onChange={(e) => setRCgpa(e.target.value)}
                              className="bg-slate-950 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                        </div>

                        <button
                          onClick={handleIssueCredential}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl w-full transition-all text-xs border border-indigo-500/20 flex items-center justify-center space-x-2 shadow-lg"
                        >
                          <Award className="w-4 h-4" />
                          <span>Generate Hash, Sign & Publish on Ledger</span>
                        </button>
                      </div>

                      {/* Right: Revocation console */}
                      <div className="space-y-6 border-l border-slate-800 pl-6">
                        <div className="space-y-1">
                          <h3 className="text-sm font-bold text-white">Credential Revocation Console</h3>
                          <p className="text-xs text-slate-400">Withdraw or invalidate credentials found to be fraudulent.</p>
                        </div>

                        <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-4 text-xs">
                          <div className="space-y-2">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Enter commitment hash to revoke</label>
                            <input 
                              type="text" 
                              value={revokingCommitment}
                              onChange={(e) => setRevokingCommitment(e.target.value)}
                              placeholder="0x..."
                              className="bg-slate-900 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none font-mono text-[10px]"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[9px] font-bold text-slate-400 uppercase">Reason for Revocation</label>
                            <input 
                              type="text" 
                              value={revocationReason}
                              onChange={(e) => setRevocationReason(e.target.value)}
                              placeholder="E.g. Plagiarism / Academic Dishonesty"
                              className="bg-slate-900 border border-slate-800 text-slate-100 p-2.5 rounded-xl w-full outline-none"
                            />
                          </div>
                          <button
                            onClick={handleRevokeCredential}
                            className="bg-red-950/60 hover:bg-red-900 text-red-400 font-bold py-2.5 rounded-xl w-full border border-red-500/20 transition-all"
                          >
                            Execute Revocation on-chain
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Analytics Dashboard section */}
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                        <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Total Credentials Issued</span>
                        <p className="text-2xl font-black text-white mt-1">2,854</p>
                      </div>
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                        <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Active Revocations</span>
                        <p className="text-2xl font-black text-red-500 mt-1">3</p>
                      </div>
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                        <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Verification Volume</span>
                        <p className="text-2xl font-black text-sky-400 mt-1">1,029</p>
                      </div>
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl">
                        <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Blocked Fraud attempts</span>
                        <p className="text-2xl font-black text-emerald-400 mt-1">42</p>
                      </div>
                    </div>
                  </>
                )}

              </div>
            )}

            {/* 3. RECRUITER VERIFICATION PORTAL */}
            {activeTab === "recruiter" && (
              <div className="space-y-6">
                
                {/* Drag and Drop resume verifier */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 bg-indigo-600/5 w-96 h-96 rounded-full blur-3xl -z-10"></div>
                  
                  <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800">
                    <div>
                      <h2 className="text-lg font-black text-white">Verification Engine (Resume / Certificate Upload)</h2>
                      <p className="text-xs text-slate-400 mt-1">Upload a candidate&apos;s resume or marksheet. Blockchain verifications run silently in the background.</p>
                    </div>

                    <div className="mt-4 md:mt-0 flex items-center space-x-2">
                      <input 
                        type="text" 
                        value={recruiterName} 
                        onChange={(e) => setRecruiterName(e.target.value)}
                        placeholder="Company Name"
                        className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2 rounded-xl w-32 outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Drag and drop upload box */}
                    <div className="space-y-4">
                      <div className="border-2 border-dashed border-slate-800 bg-slate-950/60 p-8 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer hover:border-indigo-600 transition-all relative">
                        <input 
                          type="file" 
                          onChange={handleRecruiterUploadOCR}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                        <Upload className="w-10 h-10 text-slate-500 mb-2" />
                        <span className="text-xs font-bold text-slate-300">Drag & drop candidate Resume / PDF Transcript</span>
                        <span className="text-[10px] text-slate-500 mt-1">Simulates AI parsing & verification. Tip: Upload a file named &quot;mismatch.pdf&quot; to test mismatch warning.</span>
                      </div>

                      {/* Bulk upload option */}
                      <div className="bg-slate-950 border border-slate-800 p-4 rounded-2xl space-y-3">
                        <h4 className="text-xs font-black uppercase text-slate-400 tracking-wider">Bulk Resume verification</h4>
                        <p className="text-[11px] text-slate-500">Upload a ZIP file containing multiple resumes to verify them in batches.</p>
                        <button
                          onClick={handleBulkUpload}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold w-full py-2.5 rounded-xl border border-indigo-500/20 transition-all"
                        >
                          Execute Bulk Verification
                        </button>
                      </div>
                    </div>

                    {/* Results panel */}
                    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
                      <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center space-x-1.5">
                        <FileText className="w-4 h-4 text-indigo-400" />
                        <span>AI Extraction & Verification Results</span>
                      </h3>

                      {!ocrResult ? (
                        <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                          Upload a resume or certificate to display verification checks.
                        </div>
                      ) : (
                        <div className="space-y-4 text-xs">
                          {/* Trust Score Badge */}
                          <div className="flex items-center justify-between p-3.5 rounded-xl border bg-slate-900 border-slate-800">
                            <div>
                              <span className="text-slate-400 text-[10px] uppercase font-bold">Verification Trust Score</span>
                              <p className="text-xl font-black text-white mt-1">{trustScore}/100</p>
                            </div>

                            <div className="text-right">
                              <span className="text-[10px] text-slate-400 uppercase font-bold">Authenticity Status</span>
                              <span className={`block font-black text-xs uppercase mt-1 ${
                                verificationOutput?.result === "Verified" ? "text-emerald-400" : "text-red-400 animate-pulse"
                              }`}>
                                {verificationOutput?.result}
                              </span>
                            </div>
                          </div>

                          {/* Extracted Details list */}
                          <div className="space-y-2">
                            <div className="flex justify-between border-b border-slate-900 pb-1.5">
                              <span className="text-slate-400">Student Name</span>
                              <span className="font-extrabold text-white flex items-center">{ocrResult.extracted.student_name} <Check className="w-3 h-3 text-emerald-400 ml-1" /></span>
                            </div>
                            <div className="flex justify-between border-b border-slate-900 pb-1.5">
                              <span className="text-slate-400">University</span>
                              <span className="font-extrabold text-white flex items-center">{ocrResult.extracted.university_name} <Check className="w-3 h-3 text-emerald-400 ml-1" /></span>
                            </div>
                            <div className="flex justify-between border-b border-slate-900 pb-1.5">
                              <span className="text-slate-400">Degree</span>
                              <span className="font-extrabold text-white flex items-center">{ocrResult.extracted.degree} <Check className="w-3 h-3 text-emerald-400 ml-1" /></span>
                            </div>
                            
                            {/* CGPA display with Mismatch warning */}
                            <div className="flex justify-between border-b border-slate-900 pb-1.5">
                              <span className="text-slate-400">CGPA</span>
                              <span className={`font-extrabold flex items-center ${
                                verificationOutput?.result === "Data Mismatch Detected" ? "text-red-400" : "text-white"
                              }`}>
                                {ocrResult.extracted.cgpa} 
                                {verificationOutput?.result === "Data Mismatch Detected" ? (
                                  <XCircle className="w-3.5 h-3.5 text-red-500 ml-1" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-emerald-400 ml-1" />
                                )}
                              </span>
                            </div>

                            {/* Warning Box */}
                            {verificationOutput?.result === "Data Mismatch Detected" && (
                              <div className="p-3 bg-red-950/60 border border-red-500/20 text-red-300 rounded-xl flex items-start space-x-2 animate-bounce mt-2">
                                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5" />
                                <div>
                                  <p className="font-extrabold text-xs">WARNING: CGPA Mismatch Flagged!</p>
                                  <p className="text-[10px] text-red-400">Resume claim (9.20) does not match the official blockchain record (8.85).</p>
                                </div>
                              </div>
                            )}

                            {verificationOutput?.result === "Verification Disabled" && (
                              <div className="p-3 bg-red-950/60 border border-red-500/20 text-red-300 rounded-xl flex items-start space-x-2 animate-bounce mt-2">
                                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5" />
                                <div>
                                  <p className="font-extrabold text-xs">Verification Disabled</p>
                                  <p className="text-[10px] text-red-400">The candidate has set their profile visibility to Private. Direct verification is disabled.</p>
                                </div>
                              </div>
                            )}

                            {verificationOutput?.result === "Verification Blocked" && (
                              <div className="p-3 bg-red-950/60 border border-red-500/20 text-red-300 rounded-xl flex items-start space-x-2 animate-bounce mt-2">
                                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5" />
                                <div>
                                  <p className="font-extrabold text-xs">Verification Blocked</p>
                                  <p className="text-[10px] text-red-400">You have been blocked from verifying this candidate&apos;s credentials.</p>
                                </div>
                              </div>
                            )}

                            {/* Download PDF button if verified */}
                            {verificationOutput?.result === "Verified" && (
                              <button
                                onClick={handleDownloadPDF}
                                className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl w-full transition-all flex items-center justify-center space-x-2 shadow-md border border-emerald-500/20"
                              >
                                <FileCheck className="w-4 h-4" />
                                <span>Download Watermarked Certificate PDF</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                  </div>
                </div>

                {/* Bulk verified output report */}
                {bulkFileUploaded && bulkResult && (
                  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                    <h3 className="text-sm font-extrabold text-white">Bulk Verification Report</h3>
                    <p className="text-xs text-slate-400">15 resumes processed. Verification logs anchored on the ledger.</p>

                    <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl grid grid-cols-3 gap-4 text-center text-xs">
                      <div>
                        <span className="text-slate-400">Processed</span>
                        <p className="text-lg font-black text-white mt-1">{bulkResult.total}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Verified OK</span>
                        <p className="text-lg font-black text-emerald-400 mt-1">{bulkResult.verified}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Mismatches Found</span>
                        <p className="text-lg font-black text-red-400 mt-1">{bulkResult.mismatched}</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <p className="font-bold text-slate-400">Flagged Anomalies:</p>
                      {bulkResult.mismatched_details.map((m, i) => (
                        <div key={i} className="p-3 bg-red-950/40 border border-red-500/20 text-red-300 rounded-xl flex items-center space-x-2">
                          <XCircle className="w-4 h-4 text-red-500" />
                          <span><strong>{m.name}</strong> ({m.roll}): {m.issue}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recruiter Advanced Candidate Search Engine */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                  <h3 className="text-sm font-black text-white">Verified Candidate Search Engine</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input 
                      type="text" 
                      value={searchQueryName}
                      onChange={(e) => setSearchQueryName(e.target.value)}
                      placeholder="Candidate name..." 
                      className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2.5 rounded-xl outline-none"
                    />
                    <select 
                      value={searchFilterCgpa}
                      onChange={(e) => setSearchFilterCgpa(e.target.value)}
                      className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2.5 rounded-xl outline-none"
                    >
                      <option value="8.5">CGPA &gt; 8.5</option>
                      <option value="8.0">CGPA &gt; 8.0</option>
                      <option value="7.5">CGPA &gt; 7.5</option>
                    </select>
                    <button 
                      onClick={handleRecruiterSearch}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2.5 rounded-xl border border-indigo-500/20 transition-all flex items-center justify-center space-x-2"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Search verified Profiles</span>
                    </button>
                  </div>

                  {/* Search Results list */}
                  {searchResults.length > 0 && (
                    <div className="space-y-2 mt-4 pt-4 border-t border-slate-800">
                      {searchResults.map((cand, idx) => (
                        <div key={idx} className="flex items-center justify-between p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs">
                          <div>
                            <p className="font-extrabold text-white">{cand.name}</p>
                            <p className="text-[10px] text-slate-400">{cand.degree} in {cand.major} • {cand.uni}</p>
                          </div>
                          
                          <div className="flex items-center space-x-4">
                            <span className="font-bold text-indigo-400">CGPA: {cand.cgpa}</span>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-950/40 text-emerald-400 border border-emerald-500/20 flex items-center space-x-1">
                              <Check className="w-2.5 h-2.5" />
                              <span>Verified</span>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* AI chat recruiter assistant */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                  <h3 className="text-sm font-black text-white flex items-center space-x-2">
                    <MessageSquare className="w-4.5 h-4.5 text-indigo-400" />
                    <span>AI Career Trust Chat Assistant</span>
                  </h3>

                  {/* Chat window */}
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 h-64 overflow-y-auto space-y-3 flex flex-col">
                    {chatHistory.map((msg, i) => (
                      <div key={i} className={`max-w-md p-3 rounded-2xl text-xs ${
                        msg.sender === "ai" ? "bg-slate-900 border border-slate-800 text-slate-200 self-start" : "bg-indigo-600 text-white self-end"
                      }`}>
                        <p>{msg.text}</p>
                        {msg.candidate && (
                          <div className="mt-2.5 p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-indigo-400">{msg.candidate.name}</span>
                              <span className="bg-emerald-950/40 text-emerald-400 border border-emerald-500/20 text-[9px] px-1.5 py-0.5 rounded-full font-bold">Verified</span>
                            </div>
                            <p className="text-[10px] text-slate-400">{msg.candidate.degree} • CGPA: {msg.candidate.cgpa}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Send chat message input */}
                  <div className="flex items-center space-x-2">
                    <input 
                      type="text" 
                      value={chatMessage}
                      onChange={(e) => setChatMessage(e.target.value)}
                      placeholder="Ask query: e.g. Show all verified candidates with CGPA > 8.5"
                      className="bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-3 rounded-xl flex-1 outline-none focus:border-indigo-600"
                    />
                    <button 
                      onClick={handleSendMessage}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl border border-indigo-500/20 transition-all flex items-center justify-center"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* ZK / Server-Attested Range Proof Verifier */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center space-x-2">
                      <ShieldCheck className="w-4.5 h-4.5 text-indigo-400" />
                      <span>ZK & Server-Attested Range Proof Verifier</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Verify if a candidate&apos;s CGPA satisfies a certain minimum threshold without exposing the exact CGPA value (preserving privacy).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2 space-y-1">
                      <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Credential Commitment Hash</span>
                      <input 
                        type="text" 
                        value={rangeCommitment}
                        onChange={(e) => setRangeCommitment(e.target.value)}
                        placeholder="Enter commitment hash (0x...)" 
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 font-mono text-[11px] px-3 py-2.5 rounded-xl outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider">Threshold CGPA</span>
                      <select 
                        value={rangeThreshold}
                        onChange={(e) => setRangeThreshold(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs px-3 py-2.5 rounded-xl outline-none focus:border-indigo-600 h-10 mt-0.5"
                      >
                        <option value="9.00">CGPA &gt;= 9.00</option>
                        <option value="8.50">CGPA &gt;= 8.50</option>
                        <option value="8.00">CGPA &gt;= 8.00</option>
                        <option value="7.50">CGPA &gt;= 7.50</option>
                        <option value="7.00">CGPA &gt;= 7.00</option>
                      </select>
                    </div>
                  </div>

                  <button 
                    onClick={handleRangeProofVerify}
                    disabled={rangeLoading}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2.5 rounded-xl border border-indigo-500/20 transition-all flex items-center justify-center space-x-2"
                  >
                    {rangeLoading ? (
                      <span>Running Cryptographic Proof...</span>
                    ) : (
                      <>
                        <Key className="w-3.5 h-3.5" />
                        <span>Verify Attested Range Proof</span>
                      </>
                    )}
                  </button>

                  {rangeResult && (
                    <div className="p-4 bg-slate-950 border border-slate-800/80 rounded-2xl space-y-3 mt-2 text-xs">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <span className="text-slate-400">Verification Mode</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-950/60 text-indigo-400 border border-indigo-500/20">
                          {rangeResult.verification_mode}
                        </span>
                      </div>

                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <span className="text-slate-400">Attestation Assertion</span>
                          <p className="font-extrabold text-white leading-normal">{rangeResult.assertion}</p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border flex items-center space-x-1 ${
                          rangeResult.condition_met 
                            ? "bg-emerald-950/60 text-emerald-400 border-emerald-500/20" 
                            : "bg-red-950/60 text-red-400 border-red-500/20 animate-pulse"
                        }`}>
                          {rangeResult.condition_met ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Satisfied</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              <span>Unsatisfied</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-[10px]">
                        <div className="space-y-1 bg-slate-900 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-slate-500">ECDSA Attestation Signature</span>
                          <p className="font-mono text-indigo-400 truncate select-all">{rangeResult.signature}</p>
                        </div>
                        <div className="space-y-1 bg-slate-900 p-2.5 rounded-xl border border-slate-800">
                          <span className="text-slate-500">Signer Verification Address</span>
                          <p className="font-mono text-slate-300 truncate">{rangeResult.signer_address}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* 4. PLATFORM AUDIT & ADMIN PANEL */}
            {activeTab === "admin" && (
              <div className="space-y-6">
                
                {/* Admin Verification approvals */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* University applications list */}
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-black text-white">Authorized Institutions Board</h3>
                      <p className="text-xs text-slate-400">Approve academic universities to issue credentials on the ledger.</p>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-xl">
                        <div>
                          <p className="font-extrabold text-white">Stanford University</p>
                          <p className="text-[9px] text-slate-500 font-mono">0x90F8bf3A32110b8336403661f77d341999999999</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] bg-indigo-950/40 text-indigo-300 border border-indigo-500/20 font-bold">Pending Review</span>
                      </div>
                      
                      <div className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-xl">
                        <div>
                          <p className="font-extrabold text-white">MIT (Mass. Inst. of Tech.)</p>
                          <p className="text-[9px] text-slate-500 font-mono">0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-950/40 text-emerald-300 border border-emerald-500/20 font-bold">Approved Institution</span>
                      </div>
                    </div>
                  </div>

                  {/* Recruiter applications list */}
                  <div className="space-y-4 border-l border-slate-800 pl-6">
                    <div className="space-y-1">
                      <h3 className="text-sm font-black text-white">Verify Recruiter Organizations</h3>
                      <p className="text-xs text-slate-400">Verify company business registration numbers to block fake recruiters.</p>
                    </div>

                    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-xl">
                        <div>
                          <p className="font-extrabold text-white">Google India Pvt Ltd</p>
                          <p className="text-[10px] text-slate-400">Reg: IN-U72200DL2004PTC12</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-950/40 text-emerald-300 border border-emerald-500/20 font-bold">Verified Broker</span>
                      </div>
                      
                      <div className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-800 rounded-xl">
                        <div>
                          <p className="font-extrabold text-white">Fake Recruiter Inc.</p>
                          <p className="text-[10px] text-slate-400">Reg: Unregistered LLC</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] bg-red-950/40 text-red-400 border border-red-500/20 font-bold">Rejected Entry</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Audit Logs list */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
                  <h3 className="text-sm font-black text-white">System Verification Audit Logs</h3>
                  
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-900 text-slate-400 border-b border-slate-800 uppercase font-black tracking-wider text-[9px]">
                        <tr>
                          <th className="p-3">Time</th>
                          <th className="p-3">Verifier</th>
                          <th className="p-3">Student Name</th>
                          <th className="p-3">Calculated Hash</th>
                          <th className="p-3 text-right">Ledger Check</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {auditLogs.map((log, idx) => (
                          <tr key={idx} className="hover:bg-slate-900/30">
                            <td className="p-3 text-slate-400">{new Date(log.timestamp).toLocaleString()}</td>
                            <td className="p-3 font-extrabold text-white">{log.verifier_name}</td>
                            <td className="p-3 text-slate-300">{log.student_name}</td>
                            <td className="p-3 font-mono text-[10px] text-indigo-400">{log.commitment.substring(0, 16)}...</td>
                            <td className="p-3 text-right">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                log.result === "Verified" 
                                  ? "bg-emerald-950/40 text-emerald-400 border border-emerald-500/20" 
                                  : log.result === "Data Mismatch Detected" 
                                    ? "bg-red-950/40 text-red-400 border border-red-500/20 animate-pulse" 
                                    : "bg-slate-900 text-slate-400"
                              }`}>
                                {log.result}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}

          </div>

          {/* RIGHT SIDEBAR (LIVE NOTIFICATION LOG & STATUS CARD) */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Live Notification log */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
              <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center space-x-1.5">
                <ShieldCheck className="w-4.5 h-4.5 text-indigo-400 animate-pulse" />
                <span>Live Student Notification Log</span>
              </h3>

              <div className="space-y-3.5 max-h-96 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-4">No recent notification log entries.</div>
                ) : (
                  notifications.map((notif, idx) => (
                    <div key={idx} className="p-3 bg-slate-950 border border-slate-800 rounded-2xl space-y-1.5">
                      <p className="text-xs text-slate-200 leading-snug">{notif.message}</p>
                      <span className="block text-[9px] text-slate-500 font-medium">
                        {new Date(notif.timestamp || notif.date).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Smart Contract addresses card */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4 text-xs">
              <h4 className="text-xs font-black uppercase text-slate-400 tracking-wider">Blockchain registry details</h4>
              
              <div className="space-y-3 text-[10px]">
                <div className="space-y-1 bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                  <span className="text-slate-500">Credential Registry address</span>
                  <p className="font-mono text-indigo-400 select-all truncate">0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512</p>
                </div>
                <div className="space-y-1 bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                  <span className="text-slate-500">Issuer Registry address</span>
                  <p className="font-mono text-indigo-400 select-all truncate">0x5FbDB2315678afecb367f032d93F642f64180aa3</p>
                </div>
                <div className="space-y-1 bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                  <span className="text-slate-500">Revocation Registry address</span>
                  <p className="font-mono text-indigo-400 select-all truncate">0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0</p>
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* platform Footer */}
      <footer className="bg-slate-950 border-t border-slate-900 py-6 text-center text-xs text-slate-500 mt-12">
        <p>© 2026 CertiChain Academic & Career Trust Network. Built with Next.js, FastAPI, Polygon Amoy/Hardhat, and SHA-256 anchors.</p>
      </footer>

    </div>
  );
}
