/** One place that builds the share message, used by the share buttons and the preview page. */
export function buildShareMessage(text: string, incidentUrl: string, appLabel: string, appUrl: string): string {
  return `${text}\n${incidentUrl}\n\n${appLabel} ${appUrl}`;
}
