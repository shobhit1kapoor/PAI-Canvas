/** Explain the storage and sharing behavior of this hackathon deployment. */
export function DataNotice() {
  return <main className="mx-auto max-w-3xl space-y-6 px-6 py-12 text-sm leading-7">
    <a href="/" className="underline">Back to PAI Canvas</a>
    <h1 className="text-3xl font-semibold">Your workspace data</h1>
    <p>PAI Canvas is a hackathon project. Use sample or non-sensitive content while exploring it.</p>
    <h2 className="text-lg font-semibold">On this device</h2>
    <p>Local boards, conversations, document text, and applet state are stored in this browser. Clearing browser storage removes those local copies. Provider keys you add in settings are stored on this device and used for the services you select.</p>
    <h2 className="text-lg font-semibold">AI requests</h2>
    <p>Using AI sends the prompt and relevant workspace context to the selected model provider. The hosted guest experience routes these requests through Netlify AI Gateway. Account-based and bring-your-own-key features use the configured backend or provider. Generated changes remain editable.</p>
    <h2 className="text-lg font-semibold">Cloud backups and accounts</h2>
    <p>Save to cloud uploads the board, its conversations, attached document text, applet state, and board memories to Netlify Database. Guest backups belong to a private browser session; clearing its cookie can make those backups inaccessible. This session does not provide account-based recovery or cross-device access. Signing in and enabling sync uses the separate account and collaboration service. Hosted file storage uses Netlify Blobs when configured.</p>
    <h2 className="text-lg font-semibold">Publishing</h2>
    <p>Publish a shareable snapshot makes a complete copy available to anyone with its link. It can include conversations, document text, and board memories. Changes made afterward remain private until you publish again. Revoke published links prevents future access through those links; it cannot recall copies someone already saved.</p>
    <h2 className="text-lg font-semibold">Service records</h2>
    <p>The hosted service uses an HttpOnly session cookie, hashed session identifiers, and daily request counters to associate backups and limit AI usage. Hosting and model providers may keep their own operational records. Cloud records are not automatically erased when you clear this browser.</p>
  </main>
}
