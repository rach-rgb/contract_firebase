import { DEFAULT_CONTRACT_TYPE } from "@/core/enums";
/** Fictional NDA for trying the app without a real contract. */
export const SAMPLE_NDA = `Mutual Non-Disclosure Agreement

This Agreement is made on March 4, 2026 between Hanbit Robotics Co., Ltd. (Business Reg. No. 214-81-52907), located at 17 Teheran-ro, Gangnam-gu, Seoul, represented by Jiwoo Han (the "Discloser"), and Northwind Analytics Inc., represented by Daniel Brooks (the "Recipient").

1. Confidential Information

Confidential Information means any information disclosed by the Discloser in connection with Project Heron, whether or not marked as confidential, and in any form.

2. Obligations

The Recipient shall keep Confidential Information in strict confidence and use it only to evaluate the proposed collaboration. Notices go to Jiwoo Han at jiwoo.han@hanbit-robotics.example or 02-555-0142.

3. Residual Knowledge

The Recipient may freely use any ideas, concepts and know-how retained in the unaided memory of its personnel.

4. Amendment

The Discloser may amend this Agreement unilaterally, at its sole discretion, by written notice to the Recipient.

5. Remedies

For each breach, the Recipient shall pay liquidated damages of KRW 300,000,000, remitted to account 110-482-559013, in addition to any other remedy.

6. Term

The obligations of confidentiality survive termination of this Agreement and continue indefinitely. Either party may terminate on three (3) days' written notice.

7. Governing Law

This Agreement is governed by the laws of the Republic of Korea.
`;

/** Fictional MSA for trying the Service Agreement pack without a real contract. */
export const SAMPLE_MSA = `Master Services Agreement

This Master Services Agreement is entered into on May 12, 2026 between Solstice Cloud Systems, Inc., located at 880 Mission Street, San Francisco, CA 94103 (the "Service Provider"), and Mirai BioLabs Co., Ltd. (Business Reg. No. 312-86-04911) (the "Customer").

1. Scope of Services and Deliverables

Service Provider shall deliver cloud migration milestones under Statement of Work #104. Service Provider may change the scope or fees at any time in its sole discretion. Project notices go to Mina Park at mina.park@solstice-cloud.example or (415) 891-4402.

2. Fees and Payment Terms

Customer shall pay $180,000 to account 502-910-338120 within 15 days of invoice. Overdue balances accrue a late fee of 5% per month and Service Provider may suspend services immediately without notice.

3. Warranties and Liability

All services and deliverables are provided "AS IS" without warranty of any kind. Customer shall be liable for all damages of any kind without limitation of liability.

4. Term and Termination

This Agreement shall automatically renew for successive two-year terms unless cancelled 90 days in advance. Service Provider may terminate this Agreement for convenience immediately without prior notice.
`;

export function getSampleContract(contractType = DEFAULT_CONTRACT_TYPE): {
  name: string;
  text: string;
} {
  if (contractType === "msa") {
    return { name: "Sample MSA", text: SAMPLE_MSA };
  }
  return { name: "Sample NDA", text: SAMPLE_NDA };
}
