export function buildBravoAiWakeGreeting(userFullName?: string | null) {
  const firstName = userFullName?.trim().split(/\s+/)[0];
  if (firstName) {
    return `Hello ${firstName}. It's good to hear from you.`;
  }
  return `Hello. It's good to hear from you.`;
}

export function buildBravoAiChildCaptureIntro() {
  return "I'll help you capture the child profile details.";
}
