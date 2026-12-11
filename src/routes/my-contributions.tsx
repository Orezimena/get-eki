import { createFileRoute } from "@tanstack/react-router";
import { ContributionsPage } from "./my-reviews";
export const Route = createFileRoute("/my-contributions")({
  head: () => ({
    meta: [{ title: "My Contributions — Eki" }, { name: "robots", content: "noindex" }],
  }),
  component: ContributionsPage,
});
