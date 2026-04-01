// Pure TypeScript entity — zero external dependencies

export interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  location?: string | null;
  currentTitle?: string | null;
  seniority?:
    | "Intern"
    | "Junior"
    | "Mid"
    | "Senior"
    | "Lead"
    | "Principal"
    | null;
  linkedinUrl?: string | null;
  skills: string[];
  certifications: string[];
  experienceText: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}
