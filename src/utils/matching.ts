import { PublicProfile } from '../types';

export function computeCompatibility(me: PublicProfile | null, other: PublicProfile): number {
  if (!me) return 84;
  let score = 58;

  const myInterests = new Set((me.interests || []).map((i) => i.toLowerCase()));
  const sharedInterests = (other.interests || []).filter((i) => myInterests.has(i.toLowerCase()));
  score += Math.min(sharedInterests.length * 8, 24);

  const myLangs = new Set((me.languages || []).map((l) => l.toLowerCase()));
  const sharedLangs = (other.languages || []).filter((l) => myLangs.has(l.toLowerCase()));
  score += Math.min(sharedLangs.length * 6, 12);

  if (me.intent && other.intent && me.intent === other.intent) {
    score += 5;
  }
  if (me.country && other.country && me.country.toLowerCase() === other.country.toLowerCase()) {
    score += 4;
  }

  return Math.min(99, Math.max(60, score));
}

export const FEATURED_EDITORIAL_MEMBERS: PublicProfile[] = [
  {
    uid: 'featured-selam',
    displayName: 'Selam',
    age: 26,
    gender: 'Woman',
    lookingFor: 'Everyone',
    city: 'Addis Ababa',
    country: 'Ethiopia',
    bio: 'Architectural designer & specialty coffee enthusiast. Looking for meaningful cultural exchange and warm conversations.',
    interests: ['Architecture', 'Coffee', 'Travel', 'Photography'],
    languages: ['Amharic', 'English', 'Afaan Oromo'],
    intent: 'Serious Relationship',
    photoUrl: '/src/assets/images/profile_selam_addis_1795853937034.jpg',
    photos: ['/src/assets/images/profile_selam_addis_1795853937034.jpg'],
    verified: true,
    membershipTier: 'gold',
    isOnline: true,
    isHidden: false,
  },
  {
    uid: 'featured-mateo',
    displayName: 'Mateo',
    age: 29,
    gender: 'Man',
    lookingFor: 'Women',
    city: 'Barcelona',
    country: 'Spain',
    bio: 'Urban planner who loves coastal sailing, Mediterranean cooking, and learning new languages while traveling.',
    interests: ['Sailing', 'Cooking', 'Design', 'Travel'],
    languages: ['Spanish', 'English', 'French'],
    intent: 'Long-Term & Travel Partner',
    photoUrl: '/src/assets/images/profile_mateo_barcelona_1795853936900.jpg',
    photos: ['/src/assets/images/profile_mateo_barcelona_1795853936900.jpg'],
    verified: true,
    membershipTier: 'platinum',
    isOnline: true,
    isHidden: false,
  },
  {
    uid: 'featured-amira',
    displayName: 'Amira',
    age: 27,
    gender: 'Woman',
    lookingFor: 'Everyone',
    city: 'Paris',
    country: 'France',
    bio: 'Curator at a contemporary art gallery. Weekend jazz lover seeking thoughtful international connections.',
    interests: ['Art Galleries', 'Jazz', 'Cinema', 'Literature'],
    languages: ['French', 'Arabic', 'English'],
    intent: 'Serious Relationship',
    photoUrl: '/src/assets/images/profile_amira_paris_1795853937171.jpg',
    photos: ['/src/assets/images/profile_amira_paris_1795853937171.jpg'],
    verified: true,
    membershipTier: 'vip',
    isOnline: false,
    isHidden: false,
  },
  {
    uid: 'featured-yuna',
    displayName: 'Yuna',
    age: 25,
    gender: 'Woman',
    lookingFor: 'Everyone',
    city: 'Tokyo',
    country: 'Japan',
    bio: 'Product illustrator and pour-over barista. Always excited to practice languages and share city stories.',
    interests: ['Illustration', 'Coffee', 'Hiking', 'Music'],
    languages: ['Japanese', 'English'],
    intent: 'Friendship & Dating',
    photoUrl: '/src/assets/images/profile_kenji_tokyo_1795853937488.jpg',
    photos: ['/src/assets/images/profile_kenji_tokyo_1795853937488.jpg'],
    verified: true,
    membershipTier: 'gold',
    isOnline: true,
    isHidden: false,
  },
];
