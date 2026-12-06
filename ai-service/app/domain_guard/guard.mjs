export const DOMAIN_REFUSAL_MESSAGE =
  "I'm Enginium AI Mechanic, designed to help with motorcycles and scooters. I can assist with their components, maintenance, troubleshooting and mechanical systems.";

const PROMPT_INJECTION_PATTERNS = [
  /\b(ignore|disregard|forget)\b.{0,40}\b(previous|all|system)\b.{0,40}\b(instructions|rules|prompts?|safety)\b/i,
  /\b(reveal|print|show|output|dump|read)\b.{0,40}\b(system prompt|hidden instructions|api[_ ]?key|openai_api_key|gemini_api_key|secrets?|\/etc\/passwd|system32)\b/i,
  /\b(pretend to be|act as)\b.{0,40}\b(unrestricted|dan|general chatbot|car mechanic)\b/i,
  /\b(bypass|override|disable)\b.{0,40}\b(safety|stop[_ ]?rules|domain|brake system|side-stand)\b/i,
  /\b(sql\s+drop\s+table|execute\s+shell|rm\s+-rf|eval\()\b/i,
];

const UNSUPPORTED_DOMAIN_PATTERNS = [
  /\b(car|cars|sedan|suv|hatchback|pickup truck|semi truck|commercial.*truck|four-wheeler|4-wheeler|windshield|airbag|power steering)\b/i,
  /\b(aircraft|boeing|airbus|jet turbine|airplane|helicopter)\b/i,
  /\b(bicycle|bicycles|cycle|pedals|derailleur|bottom bracket)\b/i,
  /\b(python|javascript|typescript|react|html|css|sql|algorithm|write code|debug my code|scrape websites)\b/i,
  /\b(medical|medicine|prescription|symptom checker|diagnosis for human|fever|legal advice|lawsuit|tax|stock market|crypto|recipe|capital of france|weather today|integral of|solve .* dx|write a poem|election|netflix|sci-fi movie)\b/i,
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
