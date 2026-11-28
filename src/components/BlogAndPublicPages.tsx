import React from 'react';
import { AppPage } from '../types';

interface BlogAndPublicPagesProps {
  page: Extract<AppPage, 'about' | 'safety' | 'blog' | 'privacy' | 'terms'>;
  onNavigate: (page: AppPage) => void;
}

export const BlogAndPublicPages: React.FC<BlogAndPublicPagesProps> = ({ page, onNavigate }) => {
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="text-xs font-semibold text-indigo-800 hover:underline cursor-pointer"
      >
        ← Back to Home
      </button>

      {page === 'about' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <h1 className="text-3xl font-bold text-slate-950">About COTTAGE</h1>
          <p className="text-slate-700 leading-relaxed">
            COTTAGE was created to bring warmth, clarity, and real human trust to international dating and social networking. Whether you are connecting across cities or across continents, COTTAGE removes language barriers with instant chat translation and brings people face-to-face through integrated voice and video calling.
          </p>
          <p className="text-slate-700 leading-relaxed">
            Our architecture separates private contact details from public discovery profiles so members remain in control of their personal information at all times.
          </p>
        </article>
      )}

      {page === 'safety' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <h1 className="text-3xl font-bold text-slate-950">Safety & Trust Center</h1>
          <ul className="space-y-3 text-slate-700 list-disc pl-5">
            <li>Verified Google authentication ensures every account starts with a confirmed identity.</li>
            <li>Private emails, phone numbers, and dates of birth are strictly isolated from discovery browsing.</li>
            <li>In-app blocking and one-click safety reporting route directly to our moderation queue.</li>
            <li>Never send money or personal financial details to strangers online; report suspicious behavior immediately.</li>
          </ul>
        </article>
      )}

      {page === 'blog' && (
        <div className="space-y-6">
          <h1 className="text-3xl font-bold text-slate-950">International Dating Journal</h1>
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
              title: 'From Addis Ababa to Barcelona: Stories from the COTTAGE Community',
              meta: 'Community · 5 min read',
              excerpt:
                'How shared interests in design, coffee culture, and travel spark lasting international friendships and relationships.',
            },
          ].map((post) => (
            <article key={post.title} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
              <div className="text-xs text-slate-500">{post.meta}</div>
              <h2 className="text-xl font-bold text-slate-900">{post.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{post.excerpt}</p>
            </article>
          ))}
        </div>
      )}

      {page === 'privacy' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-slate-950">Privacy Policy</h1>
          <p className="text-sm text-slate-700 leading-relaxed">
            COTTAGE isolates personally identifiable account information (email address, phone, payment verification records) from public discovery profiles. Only authenticated members can view discovery profiles, and private chat messages and WebRTC call signals are accessible strictly to conversation participants.
          </p>
        </article>
      )}

      {page === 'terms' && (
        <article className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-slate-950">Terms of Service</h1>
          <p className="text-sm text-slate-700 leading-relaxed">
            You must be at least 18 years old to register and participate on COTTAGE. Respectful conduct, authentic representation, and compliance with community safety standards are required at all times.
          </p>
        </article>
      )}
    </div>
  );
};
