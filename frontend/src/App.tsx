import { Button, Field, Input, Logo } from "@/components/ui";

export default function App() {
  return (
    <main className="mx-auto max-w-xl space-y-6 p-10">
      <Logo />
      <h1 className="text-4xl font-bold">Design system check</h1>
      <p>
        Answers come with <span className="marker">the exact passage they came from</span>.
      </p>
      <div className="flex gap-2">
        <Button>Ask</Button>
        <Button variant="secondary">Upload</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Delete</Button>
      </div>
      <Field label="Email" htmlFor="e" error="Enter a valid email.">
        <Input id="e" invalid placeholder="you@company.com" />
      </Field>
    </main>
  );
}
