export type TeamMember = {
  id: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
};

export function getAvailableTeamMembers(): TeamMember[] {
  const username =
    typeof localStorage !== "undefined" ? localStorage.getItem("username") ?? "You" : "You";
  const email =
    typeof localStorage !== "undefined" ? localStorage.getItem("user_email") ?? undefined : undefined;
  const avatarUrl =
    typeof localStorage !== "undefined" ? localStorage.getItem("avatar_url") ?? undefined : undefined;

  return [
    {
      id: "current-user",
      displayName: username,
      email,
      avatarUrl,
    },
  ];
}
