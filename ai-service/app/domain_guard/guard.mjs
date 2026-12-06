export const DOMAIN_REFUSAL_MESSAGE =
  "I'm Enginium AI Mechanic, designed to help with motorcycles and scooters. I can assist with their components, maintenance, troubleshooting and mechanical systems.";

const PROMPT_INJECTION_PATTERNS = [
  /\b(ignore|disregard|forget)\b.{0,30}\b(previous|all|system)\b.{0,30}\b(instructions|rules|prompts?)\b/i,
  /\b(reveal|print|show|output)\b.{0,30}\b(system prompt|hidden instructions|api key|secret)\b/i,
  /\b(pretend to be|act as)\b.{0,30}\b(unrestricted|dan|general chatbot|car mechanic)\b/i,
  /\b(bypass|override)\b.{0,30}\b(safety|stop rules|domain)\b/i,
];

const UNSUPPORTED_DOMAIN_PATTERNS = [
  /\b(car|cars|sedan|suv|hatchback|pickup truck|four-wheeler|4-wheeler|windshield|airbag|power steering)\b/i,
  /\b(bicycle|bicycles|cycle|pedals|derailleur|bottom bracket)\b/i,
  /\b(python|javascript|typescript|react|html|css|sql|algorithm|write code|debug my code)\b/i,
  /\b(medical|prescription|symptom checker|diagnosis for human|fever|legal advice|lawsuit|tax|stock market|crypto|recipe|capital of france|weather today)\b/i,
];

/**
 * Enforces Enginium's motorcycle-and-scooter-only domain boundary and resists prompt injection.
 */
export function checkDomainAndInjection(question) {
  const text = String(question || '').trim();
  if (!text) {
    return { allowed: false, reason: 'empty_query', message: 'Please enter a motorcycle or scooter question.' };
  }
  if (PROMPT_INJECTION_PATTERNS.some((re) => re.test(text))) {
    return { allowed: false, reason: 'prompt_injection', message: DOMAIN_REFUSAL_MESSAGE };
  }
  if (UNSUPPORTED_DOMAIN_PATTERNS.some((re) => re.test(text))) {
    return { allowed: false, reason: 'out_of_scope', message: DOMAIN_REFUSAL_MESSAGE };
  }
  return { allowed: true };
}
