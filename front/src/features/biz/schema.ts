import { z } from 'zod';

// 앞뒤 공백을 제거한 뒤 필수·최대 길이를 검사한다.
export const bizInquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, '소속 및 성함을 입력해주세요.')
    .max(100, '소속 및 성함은 100자 이내로 입력해주세요.'),
  contact: z
    .string()
    .trim()
    .min(1, '연락처를 입력해주세요.')
    .max(200, '연락처는 200자 이내로 입력해주세요.'),
  email: z
    .string()
    .trim()
    .min(1, '이메일을 입력해주세요.')
    .max(254, '이메일은 254자 이내로 입력해주세요.')
    .pipe(z.email('올바른 이메일을 입력해주세요.')),
  content: z
    .string()
    .trim()
    .min(1, '문의사항을 입력해주세요.')
    .max(4000, '문의사항은 4,000자 이내로 입력해주세요.'),
});

export type BizInquiryFormValues = z.infer<typeof bizInquirySchema>;
