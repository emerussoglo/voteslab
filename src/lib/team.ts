export interface TeamMember {
  name: string;
  role: string;
  photo: string;
  networkUrl?: string;
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    name: 'SOGLO Émérus',
    role: 'Fondateur',
    photo: '/team/emerus-soglo.jpg',
  },
];
