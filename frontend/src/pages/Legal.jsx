import React from 'react';
import { Link } from 'react-router-dom';

// Plain-language Privacy Policy and Terms. Whoever runs a public deployment
// should review these with their institution and fill in the contact line.
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL || 'the site administrator';
const UPDATED = '27 November 2026';

function Doc({ kicker, title, children }) {
  return (
    <article className="mx-auto max-w-3xl px-4 sm:px-6 py-14">
      <div className="label-mono">{kicker} · updated {UPDATED}</div>
      <h1 className="mt-3 font-display text-4xl font-semibold">{title}</h1>
      <div className="mt-8 space-y-6 leading-relaxed text-white/80 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{children}</div>
    </article>
  );
}

export function Privacy() {
  return (
    <Doc kicker="Privacy policy" title="How we handle your data">
      <p>AI Debate Arena is a practice platform for placement preparation and debating. This page explains what we store, why, and the control you have. It is written to follow India’s Digital Personal Data Protection Act, 2023 and similar laws such as the GDPR.</p>
      <h2>What we store</h2>
      <ul>
        <li><b>Account:</b> username, email, optional full name, bio and target role, and a securely hashed password (we never store the password itself).</li>
        <li><b>Your practice:</b> debate transcripts and scores, aptitude and exam attempts, mock interview answers and feedback, code you submit, your study plan, XP, streaks and badges.</li>
        <li><b>Exam integrity events:</b> during a mock exam, whether you switched tabs or left full screen (counts and times only).</li>
        <li><b>Proctoring:</b> during interviews, debates, tests and the coding round your camera and microphone are monitored live in your browser (audio and video are not recorded). A small camera snapshot is saved about once a minute and whenever a rule is broken (switching tabs or apps, leaving full screen, turning the camera or microphone off), together with the violation. Only administrators can see them, and they are <b>deleted automatically after 30 days</b>.</li>
        <li><b>Résumé text</b> you paste into a mock interview is used to write that interview’s questions and is <b>deleted when the interview finishes</b>.</li>
        <li><b>Technical:</b> a session cookie that keeps you signed in, and error reports (the error message, page and browser type) to fix bugs.</li>
      </ul>
      <h2>Why</h2>
      <p>Only to run the service you use: scoring, feedback, progress tracking, leaderboards (username, XP and rating only), account security and fixing errors. We don’t sell data, show ads or use tracking cookies.</p>
      <h2>AI processing</h2>
      <p>Debate replies and judging, interview questions and scoring, and fact-checking send the text you submit to <b>Google Gemini</b>. Google processes it under its API terms. Don’t include personal details you don’t want processed this way. When AI is unavailable, built-in rules are used instead and results say so.</p>
      <h2>Who can see it</h2>
      <p>You, and site administrators (who can see practice results to manage the platform). Live debate opponents and spectators see that debate’s transcript.</p>
      <h2>How long we keep it</h2>
      <p>Until you delete your account. Error reports and email logs are kept in small rolling stores and overwritten automatically.</p>
      <h2>Your rights</h2>
      <ul>
        <li><b>Access and portability:</b> download everything we store about you from <Link to="/profile" className="underline">Profile → Your data</Link>.</li>
        <li><b>Correction:</b> edit your profile at any time.</li>
        <li><b>Erasure:</b> delete your account from your profile. Your data is removed immediately; in shared live debates your name is replaced with “Deleted user”. Backups roll over within 14 days.</li>
        <li><b>Questions or complaints:</b> contact {CONTACT}.</li>
      </ul>
      <h2>Security</h2>
      <p>Passwords are hashed with PBKDF2-SHA256, sessions use httpOnly cookies, submitted code runs in an isolated sandbox with no network access, and all traffic should be served over HTTPS in production.</p>
    </Doc>
  );
}

export function Terms() {
  return (
    <Doc kicker="Terms of use" title="Terms of use">
      <p>By creating an account you agree to these terms and to the <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
      <h2>Using the service</h2>
      <ul>
        <li>It’s a practice tool. Scores, AI feedback and readiness estimates are guidance, not a guarantee of any exam or job outcome.</li>
        <li>Keep your password private. You’re responsible for activity on your account.</li>
        <li>Be respectful in live debates. No harassment, hate speech or sharing other people’s personal data.</li>
        <li>Don’t try to break or overload the service, get around the code sandbox, or access other people’s accounts.</li>
        <li>Mock exams record tab switches and leaving full screen; repeated switching can end an attempt early.</li>
      </ul>
      <h2>Your content</h2>
      <p>You own what you write. You let us store and process it to run the service, including sending it to the AI provider described in the Privacy Policy.</p>
      <h2>Accounts</h2>
      <p>You can delete your account at any time. Administrators may suspend accounts that break these terms.</p>
      <h2>No warranty</h2>
      <p>The service is provided as is, without guarantees of availability or accuracy, to the extent the law allows.</p>
      <h2>Contact</h2>
      <p>Questions: {CONTACT}.</p>
    </Doc>
  );
}
