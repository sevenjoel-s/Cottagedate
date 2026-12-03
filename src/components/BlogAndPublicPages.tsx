import React from 'react';
import { AppPage, AppSettings } from '../types';

interface BlogAndPublicPagesProps {
  page: Extract<AppPage, 'about' | 'safety' | 'blog' | 'privacy' | 'terms'>;
  settings?: AppSettings;
  onNavigate: (page: AppPage) => void;
}

export const BlogAndPublicPages: React.FC<BlogAndPublicPagesProps> = ({
  page,
  settings,
  onNavigate,
}) => {
  const siteName = settings?.siteName || 'COTTAGE';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
      >
        ← Back to Home
      </button>

      {page === 'about' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#2A1C19]">About {siteName}</h1>
          <p className="text-stone-700 leading-relaxed">
            {settings?.description ||
              `${siteName} was created to bring warmth, clarity, and real human trust to international dating and social networking. Whether you are connecting across cities or across continents, ${siteName} removes language barriers with instant chat translation and brings people face-to-face through integrated voice and video calling.`}
          </p>
          {(settings?.contactEmail || settings?.supportPhone) && (
            <div className="pt-3 border-t border-stone-100 text-xs text-stone-600 space-y-1">
              {settings.contactEmail && <div>Support Email: {settings.contactEmail}</div>}
              {settings.supportPhone && <div>Support Phone: {settings.supportPhone}</div>}
            </div>
          )}
        </article>
      )}

      {page === 'safety' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Safety & Community Guidelines</h1>
          {settings?.communityGuidelines && (
            <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
              {settings.communityGuidelines}
            </p>
          )}
          <ul className="space-y-3 text-stone-700 list-disc pl-5 text-sm">
            <li>Verified Google authentication ensures every account starts with a confirmed identity.</li>
            <li>Private emails, phone numbers, and dates of birth are strictly isolated from discovery browsing.</li>
            <li>In-app blocking and one-click safety reporting route directly to our moderation queue.</li>
            <li>Never send money or personal financial details to strangers online; report suspicious behavior immediately.</li>
          </ul>
        </article>
      )}

      {page === 'blog' && (
        <div className="space-y-6">
          <h1 className="text-3xl font-bold text-[#2A1C19]">International Dating Journal</h1>
          {[
            {
              title: 'Navigating Cross-Cultural First Conversations with Confidence',
              meta: 'Culture · 4 min read',
              excerpt:
                'How curiosity, active listening, and live chat translation turn language differences into shared moments.',
            },
            {
              title: 'Preparing for Your First Video Date Across Time Zones',
              meta: 'Video Dating · 3 min read',
              excerpt:
                'Practical tips for lighting, conversation starters, and building comfort before meeting in person.',
            },
            {
              title: `From Addis Ababa to Barcelona: Stories from the ${siteName} Community`,
              meta: 'Community · 5 min read',
              excerpt:
                'How shared interests in design, coffee culture, and travel spark lasting international friendships and relationships.',
            },
          ].map((post) => (
            <article key={post.title} className="bg-white border border-stone-200 rounded-2xl p-6 space-y-2">
              <div className="text-xs text-stone-500">{post.meta}</div>
              <h2 className="text-xl font-bold text-[#2A1C19]">{post.title}</h2>
              <p className="text-sm text-stone-600 leading-relaxed">{post.excerpt}</p>
            </article>
          ))}
        </div>
      )}

      {page === 'privacy' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Privacy Policy</h1>
          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
            {settings?.privacyContent ||
              `${siteName} isolates personally identifiable account information (email address, phone, payment verification records) from public discovery profiles. Only authenticated members can view discovery profiles, and private chat messages and WebRTC call signals are accessible strictly to conversation participants.`}
          </p>
        </article>
      )}

      {page === 'terms' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Terms of Service</h1>
          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
            {settings?.termsContent ||
              `You must be at least ${settings?.minimumAge || 18} years old to register and participate on ${siteName}. Respectful conduct, authentic representation, and compliance with community safety standards are required at all times.`}
          </p>
        </article>
      )}
    </div>
  );
};

