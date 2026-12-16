import { Button, Section, Text } from '@react-email/components';
import {
  emailButtonSectionStyle,
  emailCtaButtonStyle,
  emailParagraphStyle,
} from './emailBrand';
import { GarIqEmailLayout } from './GarIqEmailLayout';

export type AdminMessageEmailProps = {
  /** Used as the inbox preview text. */
  subject: string;
  /** Free text; blank lines separate paragraphs, single newlines stay line breaks. */
  body: string;
};

const URL_PATTERN = /https?:\/\/[^\s<>"]+/i;

function splitParagraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

export function AdminMessageEmail({ subject, body }: AdminMessageEmailProps) {
  const paragraphs = splitParagraphs(body);
  const ctaUrl = body.match(URL_PATTERN)?.[0];

  return (
    <GarIqEmailLayout preview={subject}>
      {paragraphs.map((paragraph, index) => (
        <Text key={index} style={{ ...emailParagraphStyle, whiteSpace: 'pre-line' }}>
          {paragraph}
        </Text>
      ))}
      {ctaUrl ? (
        <Section style={emailButtonSectionStyle}>
          <Button href={ctaUrl} style={emailCtaButtonStyle}>
            Open link
          </Button>
        </Section>
      ) : null}
    </GarIqEmailLayout>
  );
}
