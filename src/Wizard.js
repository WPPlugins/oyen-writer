import { useEffect, useRef, useState } from '@wordpress/element';
import {
	Button,
	Card,
	CardBody,
	CheckboxControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, WatchHow, HeroVideo, Loading, STATUS_PROGRESS, ASSETS, SITE_URL, money, useHeroVideo, usePolling } from './common';
import { DEFAULT_VIDEO } from './video-default';
import IdeasStep from './IdeasStep';
import { SAMPLE } from './sample';

export const DAYS = [
	[ 1, __( 'Mon', 'oyen-writer' ) ],
	[ 2, __( 'Tue', 'oyen-writer' ) ],
	[ 3, __( 'Wed', 'oyen-writer' ) ],
	[ 4, __( 'Thu', 'oyen-writer' ) ],
	[ 5, __( 'Fri', 'oyen-writer' ) ],
	[ 6, __( 'Sat', 'oyen-writer' ) ],
	[ 0, __( 'Sun', 'oyen-writer' ) ],
];

const WRITING_STAGES = [
	{ status: 'queued', label: __( 'Getting started', 'oyen-writer' ) },
	{ status: 'researching', label: __( 'Researching your topic and your existing posts', 'oyen-writer' ) },
	{ status: 'writing', label: __( 'Writing the article', 'oyen-writer' ) },
	{ status: 'reviewing', label: __( 'Checking quality and SEO', 'oyen-writer' ) },
	{ status: 'imaging', label: __( 'Creating images', 'oyen-writer' ) },
	{ status: 'ready', label: __( 'Delivering it to your site', 'oyen-writer' ) },
];

export const TONES = [
	{ value: 'friendly', label: __( 'Friendly', 'oyen-writer' ) },
	{ value: 'professional', label: __( 'Professional', 'oyen-writer' ) },
	{ value: 'authoritative', label: __( 'Authoritative', 'oyen-writer' ) },
	{ value: 'casual', label: __( 'Casual', 'oyen-writer' ) },
	{ value: 'witty', label: __( 'Witty', 'oyen-writer' ) },
];

const NICHE_EXAMPLES = [
	__( 'Home espresso brewing for beginners', 'oyen-writer' ),
	__( 'Budget travel in Southeast Asia', 'oyen-writer' ),
	__( 'Small business bookkeeping tips', 'oyen-writer' ),
	__( 'Beginner vegetable gardening', 'oyen-writer' ),
];

const TYPES = [
	[ 'how_to', __( 'How-to guides', 'oyen-writer' ) ],
	[ 'guide', __( 'In-depth guides', 'oyen-writer' ) ],
	[ 'listicle', __( 'Lists', 'oyen-writer' ) ],
	[ 'comparison', __( 'Comparisons', 'oyen-writer' ) ],
	[ 'explainer', __( 'Explainers', 'oyen-writer' ) ],
];

export const DEFAULT_SETTINGS = {
	niche: '',
	audience: '',
	topic_source: 'niche',
	keywords: [],
	tone: 'friendly',
	article_length: 'medium',
	article_types: [ 'how_to', 'guide' ],
	images_enabled: true,
	images_per_article: 2,
	image_style: 'auto',
	publish_mode: 'draft',
	posts_per_week: 3,
	publish_days: [ 1, 3, 5 ],
	publish_time_local: '09:00',
	timezone: 'UTC',
	default_category: null,
	default_author: null,
	internal_links_enabled: true,
	faq_enabled: true,
	toc_enabled: true,
	schema_enabled: true,
	brand_voice: '',
};

function Stepper( { step, names } ) {
	return (
		<ol className="abai-stepper" aria-label={ __( 'Setup progress', 'oyen-writer' ) }>
			{ names.map( ( label, i ) => (
				<li key={ label } className={ i === step ? 'is-current' : i < step ? 'is-done' : '' } aria-current={ i === step ? 'step' : undefined }>
					<span className="abai-stepper__n" aria-hidden="true">{ i < step ? '✓' : i + 1 }</span>{ ' ' }
					<span className="abai-stepper__label">{ label }</span>
					{ i < step && <span className="screen-reader-text"> { __( '(done)', 'oyen-writer' ) }</span> }
				</li>
			) ) }
		</ol>
	);
}

const GoogleMark = () => (
	<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
		<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
		<path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z" />
		<path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
		<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
	</svg>
);

/**
 * The first screen a new owner sees. It sells honestly (the video tour, a link to a real unedited sample,
 * what is free), then asks for one click. Nothing is sent to the service until "Continue with Google" is pressed.
 */
function ConnectStep( { onDone, pending } ) {
	// A page opened while a Google sign-in is still going on (another tab, a reload) shows the waiting state and
	// continues by itself, instead of offering a fresh "Continue with Google" that would start over.
	const inProgress = pending?.status === 'pending';
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ waiting, setWaiting ] = useState( inProgress );
	const [ hiccups, setHiccups ] = useState( 0 );
	const [ blocked, setBlocked ] = useState( '' );
	const [ choosing, setChoosing ] = useState( inProgress && pending?.waiting_for === 'site_choice' );
	// Email sign-in (no Google account needed): email -> 6-digit code -> connected, like the dashboard.
	const [ emailStep, setEmailStep ] = useState( 'off' ); // off | email | code
	const [ email, setEmail ] = useState( '' );
	const [ code, setCode ] = useState( '' );
	const sendCode = async ( e ) => {
		e?.preventDefault();
		setBusy( true );
		setError( '' );
		try {
			await api.post( '/connect/start', { email: email.trim() } );
			setEmailStep( 'code' );
			setCode( '' );
		} catch ( err ) {
			setError( errorMessage( err ) );
		}
		setBusy( false );
	};
	const verifyCode = async ( e ) => {
		e?.preventDefault();
		setBusy( true );
		setError( '' );
		try {
			await api.post( '/connect/verify', { email: email.trim(), code: code.replace( /\D/g, '' ) } );
			setBusy( false );
			onDone();
			return;
		} catch ( err ) {
			setError( errorMessage( err ) );
		}
		setBusy( false );
	};

	const startGoogle = async () => {
		setBusy( true );
		setError( '' );
		setBlocked( '' );
		setHiccups( 0 );
		try {
			const r = await api.post( '/connect/google/start', {} );
			// Pop-up blockers can stop the new tab; then we show the link to click instead. (With "noopener" in the
			// features window.open always returns null, so we cut the opener link by hand to detect a real block.)
			const w = window.open( r.url, '_blank' );
			if ( w ) {
				try {
					w.opener = null;
				} catch ( e ) {
					// ignore
				}
			} else if ( /^https:\/\//i.test( r.url ) ) {
				setBlocked( r.url );
			}
			setWaiting( true );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};
	// While the owner signs in with Google in the other tab, ask whether it finished.
	usePolling(
		async () => {
			try {
				const r = await api.get( '/connect/google/poll' );
				if ( r.status === 'ready' ) {
					setWaiting( false );
					onDone();
				} else if ( [ 'failed', 'expired', 'claimed' ].includes( r.status ) ) {
					setWaiting( false );
					setError( r.message || __( 'Google sign-in did not finish. Press Continue with Google to try again.', 'oyen-writer' ) );
				} else if ( r.waiting_for === 'site_choice' ) {
					setChoosing( true ); // the owner is choosing which site to move Oyen Writer from, in the other tab
				} else if ( r.hiccup ) {
					setHiccups( ( n ) => n + 1 );
				} else {
					setHiccups( 0 );
				}
			} catch ( e ) {
				setHiccups( ( n ) => n + 1 );
			}
		},
		2500,
		waiting,
		{
			maxMs: 6000,
			limitMs: 20 * 60 * 1000,
			onTimeout: () => {
				setWaiting( false );
				setError( __( 'The sign-in link expired. Press Continue with Google to start again.', 'oyen-writer' ) );
			},
		}
	);

	return (
		<div className="abai-welcome2">
			<div className="abai-welcome2__pitch">
				<img className="abai-welcome2__cat" src={ ASSETS + 'cat-wave.webp' } width="112" height="112" alt="" />
				<p className="abai-pill"><span className="abai-pill__lamp" aria-hidden="true"></span>{ __( 'Welcome to Oyen Writer', 'oyen-writer' ) }</p>
				<h2 className="abai-display">{ __( 'Post great articles every week, without lifting a finger.', 'oyen-writer' ) }</h2>
				<p className="abai-lead">
					{ __( 'Steady, high-quality posts are how blogs grow. Oyen Writer plans the topics, writes each article, checks it, makes the images and delivers it here, on the schedule you choose. Start small, and grow into a media empire when you are ready.', 'oyen-writer' ) }
				</p>
				<ul className="abai-ticks">
					<li>{ __( 'Your first article is free. No card needed.', 'oyen-writer' ) }</li>
					<li>{ __( 'Arrives as a draft by default, so you can read it before it goes live.', 'oyen-writer' ) }</li>
					<li>{ __( 'Images, SEO title and description, FAQ and links to your own posts, done for you.', 'oyen-writer' ) }</li>
				</ul>
				<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
				{ waiting ? (
					<div className="abai-waiting" role="status">
						<Loading
							label={
								choosing
									? __( 'Your plan’s site is already in use. Choose in the other tab whether to move Oyen Writer to this site. This page continues by itself.', 'oyen-writer' )
									: __( 'Finish signing in with Google in the new tab. This page continues by itself.', 'oyen-writer' )
							}
						/>
						{ blocked && (
							<p>
								{ __( 'No new tab? Your browser may have blocked it.', 'oyen-writer' ) }{ ' ' }
								<a href={ blocked } target="_blank" rel="noopener noreferrer">{ __( 'Open the sign-in page', 'oyen-writer' ) }</a>
							</p>
						) }
						{ hiccups >= 4 && <p className="description">{ __( 'We are having trouble reaching Oyen Writer from your site. We will keep trying for a few minutes.', 'oyen-writer' ) }</p> }
						<Button variant="tertiary" onClick={ () => setWaiting( false ) }>{ __( 'Cancel', 'oyen-writer' ) }</Button>
					</div>
				) : (
					<>
						<Button variant="primary" className="abai-google__btn" onClick={ startGoogle } isBusy={ busy && emailStep === 'off' } disabled={ busy }>
							<span className="abai-google__mark"><GoogleMark /></span>
							{ __( 'Continue with Google', 'oyen-writer' ) }
						</Button>
						{ emailStep === 'off' && (
							<p className="abai-email-alt">
								<Button variant="link" onClick={ () => setEmailStep( 'email' ) }>{ __( 'No Google account? Use your email', 'oyen-writer' ) }</Button>
							</p>
						) }
						{ emailStep === 'email' && (
							<form className="abai-email-form" onSubmit={ sendCode }>
								<TextControl label={ __( 'Your email', 'oyen-writer' ) } type="email" value={ email } onChange={ setEmail } autoComplete="email" __nextHasNoMarginBottom />
								<div className="abai-btnrow">
									<Button variant="secondary" type="submit" isBusy={ busy } disabled={ busy || ! /\S+@\S+\.\S+/.test( email ) }>{ __( 'Email me a code', 'oyen-writer' ) }</Button>
									<Button variant="tertiary" onClick={ () => setEmailStep( 'off' ) }>{ __( 'Cancel', 'oyen-writer' ) }</Button>
								</div>
								<p className="description">{ __( 'We send a 6-digit code. No password needed.', 'oyen-writer' ) }</p>
							</form>
						) }
						{ emailStep === 'code' && (
							<form className="abai-email-form" onSubmit={ verifyCode }>
								<TextControl label={ sprintf( /* translators: %s: email address */ __( 'The 6-digit code we sent to %s', 'oyen-writer' ), email.trim() ) } value={ code } onChange={ ( v ) => setCode( v.replace( /\D/g, '' ).slice( 0, 6 ) ) } inputMode="numeric" autoComplete="one-time-code" __nextHasNoMarginBottom />
								<div className="abai-btnrow">
									<Button variant="primary" type="submit" isBusy={ busy } disabled={ busy || code.length !== 6 }>{ __( 'Connect this site', 'oyen-writer' ) }</Button>
									<Button variant="tertiary" onClick={ () => setEmailStep( 'email' ) }>{ __( 'Use another email', 'oyen-writer' ) }</Button>
								</div>
								<p className="description">{ __( 'Did not get it? Check spam, or send it again.', 'oyen-writer' ) } <Button variant="link" onClick={ sendCode } disabled={ busy }>{ __( 'Send again', 'oyen-writer' ) }</Button></p>
							</form>
						) }
					</>
				) }
				<p className="abai-fine">
					{ __( 'Nothing is sent to Oyen Writer until you press a button. We only receive your email address, never your password.', 'oyen-writer' ) }{ ' ' }
					{ __( 'By Oyen Studios.', 'oyen-writer' ) }
				</p>
			</div>
			<aside className="abai-welcome2__video" aria-label={ __( 'Video tour of Oyen Writer', 'oyen-writer' ) }>
				<HeroVideo video={ DEFAULT_VIDEO } />
				<p className="abai-welcome2__more">
					<a className="components-button is-secondary" href={ SITE_URL + '/how-to' } target="_blank" rel="noopener noreferrer">{ __( 'See all how-to videos', 'oyen-writer' ) }</a>{ ' ' }
					<WatchHow place="firstRun" small />
				</p>
				<p className="abai-welcome2__sample">
					<a href={ SITE_URL + SAMPLE.path } target="_blank" rel="noopener noreferrer">{ __( 'Read a real, unedited sample article', 'oyen-writer' ) }</a>
					{ ' · ' }
					<a href={ SITE_URL + '/samples' } target="_blank" rel="noopener noreferrer">{ __( 'See 25 sample sites', 'oyen-writer' ) }</a>
				</p>
			</aside>
		</div>
	);
}

/** Who the owner is writing for. It changes the suggestions (plans, examples), never what they can do. */
const AUDIENCES = [
	{ id: 'own', title: __( 'My own blog', 'oyen-writer' ), text: __( 'A business, a passion or a side project.', 'oyen-writer' ) },
	{ id: 'clients', title: __( 'Sites I run for clients', 'oyen-writer' ), text: __( 'Freelancers and agencies. Each site gets its own voice.', 'oyen-writer' ) },
	{ id: 'portfolio', title: __( 'Several sites of my own', 'oyen-writer' ), text: __( 'Niche sites, each on its own schedule.', 'oyen-writer' ) },
];

const remember = ( key, value ) => {
	try {
		window.localStorage.setItem( key, value );
	} catch ( e ) {
		// private mode: fine, it is only a hint for later screens
	}
};

/** Step 2: who it is for, what the blog is about, and what we found on the site. */
function BlogStep( { status, s, set, onNext } ) {
	const p = status.profile || {};
	const [ who, setWho ] = useState( () => {
		try {
			return window.localStorage.getItem( 'abaiAudience' ) || 'own';
		} catch ( e ) {
			return 'own';
		}
	} );
	const keywordsText = ( s.keywords || [] ).join( '\n' );
	const ok = s.niche.trim().length >= 2;
	const next = () => {
		remember( 'abaiAudience', who );
		onNext();
	};
	return (
		<>
			<h2 className="abai-step-title" tabIndex="-1">{ __( 'Create your first campaign', 'oyen-writer' ) }</h2>
			<p className="description">{ __( 'A campaign is one subject your site writes about. Start with one; you can add more later, each with its own topics, style and money links.', 'oyen-writer' ) }</p>
			<fieldset className="abai-goals abai-goals--row">
				<legend>{ __( 'Who are you writing for?', 'oyen-writer' ) }</legend>
				{ AUDIENCES.map( ( o ) => (
					<label key={ o.id } className={ 'abai-goal' + ( who === o.id ? ' is-selected' : '' ) }>
						<input type="radio" name="abai-who" value={ o.id } checked={ who === o.id } onChange={ () => setWho( o.id ) } className="abai-goal__input" />
						<strong>{ o.title }</strong>
						<span>{ o.text }</span>
					</label>
				) ) }
			</fieldset>
			<TextareaControl
				label={ who === 'own' ? __( 'What is this blog about?', 'oyen-writer' ) : __( 'What is this site about?', 'oyen-writer' ) }
				help={ __( 'A sentence or two is enough. Be specific: "Sourdough baking at home" works better than "Food".', 'oyen-writer' ) }
				value={ s.niche }
				onChange={ ( v ) => set( { niche: v } ) }
				rows={ 2 }
				__nextHasNoMarginBottom
			/>
			{ ! s.niche.trim() && (
				<div className="abai-chips" role="group" aria-label={ __( 'Examples', 'oyen-writer' ) }>
					{ NICHE_EXAMPLES.map( ( ex ) => (
						<Button key={ ex } variant="secondary" size="small" onClick={ () => set( { niche: ex } ) }>
							{ ex }
						</Button>
					) ) }
				</div>
			) }
			<TextControl
				label={ __( 'Who reads it? (optional)', 'oyen-writer' ) }
				help={ __( 'Example: "Home bakers who keep getting flat loaves". It helps every article speak to the right person.', 'oyen-writer' ) }
				value={ s.audience }
				onChange={ ( v ) => set( { audience: v } ) }
				__nextHasNoMarginBottom
			/>
			<details className="abai-advanced">
				<summary>{ __( 'I already have keywords I want to rank for', 'oyen-writer' ) }</summary>
				<ToggleControl
					label={ __( 'Write about my keywords instead of planning topics for me', 'oyen-writer' ) }
					checked={ s.topic_source === 'keywords' }
					onChange={ ( v ) => set( { topic_source: v ? 'keywords' : 'niche' } ) }
					__nextHasNoMarginBottom
				/>
				{ s.topic_source === 'keywords' && (
					<TextareaControl label={ __( 'Keywords (one per line)', 'oyen-writer' ) } value={ keywordsText } onChange={ ( v ) => set( { keywords: v.split( '\n' ).map( ( x ) => x.trim() ).filter( Boolean ).slice( 0, 200 ) } ) } rows={ 5 } __nextHasNoMarginBottom />
				) }
			</details>
			<div className="abai-found">
				<p className="abai-found__h">{ __( 'What we found on your site', 'oyen-writer' ) }</p>
				<ul>
					<li>
						{ sprintf(
							/* translators: 1: site title, 2: language code */
							__( '%1$s, written in %2$s', 'oyen-writer' ),
							p.title || __( 'Your site', 'oyen-writer' ),
							p.language || 'en'
						) }
					</li>
					<li>
						{ sprintf(
							/* translators: %d: number of published posts */
							_n( '%d published post: new articles will link to it, never repeat it', '%d published posts: new articles will link to them, never repeat them', p.post_count || 0, 'oyen-writer' ),
							p.post_count || 0
						) }
					</li>
					<li>
						{ p.seo_plugin
							? sprintf( /* translators: %s: SEO plugin name */ __( '%s: we fill in its title, description and focus keyword', 'oyen-writer' ), p.seo_plugin )
							: __( 'No SEO plugin: we add the meta description and schema ourselves, only on posts we create', 'oyen-writer' ) }
					</li>
				</ul>
			</div>
			<p className="abai-nav">
				<Button variant="primary" onClick={ next } disabled={ ! ok }>{ __( 'Continue', 'oyen-writer' ) }</Button>
			</p>
		</>
	);
}

/** A one-line, plain-English summary of what the settings will produce. */
function Preview( { s } ) {
	const lengths = { short: 800, medium: 1500, long: 2500 };
	const days = DAYS.filter( ( [ d ] ) => s.publish_days.includes( d ) ).map( ( [ , l ] ) => l ).join( ', ' );
	const tone = ( TONES.find( ( t ) => t.value === s.tone ) || TONES[ 0 ] ).label;
	return (
		<div className="abai-preview" aria-live="polite">
			<p className="abai-preview__h">{ __( 'What you will get', 'oyen-writer' ) }</p>
			<p className="abai-preview__line">
				{ sprintf(
					/* translators: 1: tone, for example "Friendly", 2: number of words */
					__( '%1$s articles of about %2$s words', 'oyen-writer' ),
					tone,
					( lengths[ s.article_length ] || 1500 ).toLocaleString()
				) }
				{ s.images_enabled
					? ', ' + sprintf( /* translators: %d: number of images */ _n( 'with %d image', 'with %d images', s.images_per_article, 'oyen-writer' ), s.images_per_article )
					: ', ' + __( 'no images', 'oyen-writer' ) }
			</p>
			<p className="abai-preview__line">
				{ sprintf(
					/* translators: 1: days of the week, 2: time */
					__( 'On autopilot: every %1$s at %2$s', 'oyen-writer' ),
					days,
					s.publish_time_local
				) }
			</p>
			<p className={ 'abai-preview__line ' + ( s.publish_mode === 'publish' ? 'is-live' : 'is-draft' ) }>
				{ s.publish_mode === 'publish'
					? __( 'Published straight away', 'oyen-writer' )
					: __( 'Saved as drafts for you to read first', 'oyen-writer' ) }
			</p>
		</div>
	);
}

/** Step 3: how articles should read and when they arrive, with a live summary. */
function StyleStep( { s, set, onNext, onBack, saving, status } ) {
	const toggleType = ( t ) => {
		const has = s.article_types.includes( t );
		const next = has ? s.article_types.filter( ( x ) => x !== t ) : [ ...s.article_types, t ];
		set( { article_types: next.length ? next : s.article_types } );
	};
	const toggleDay = ( d ) => {
		const has = s.publish_days.includes( d );
		const next = has ? s.publish_days.filter( ( x ) => x !== d ) : [ ...s.publish_days, d ];
		if ( next.length ) {
			set( { publish_days: next, posts_per_week: next.length } );
		}
	};
	return (
		<>
			<h2 className="abai-step-title" tabIndex="-1">{ __( 'Style and schedule', 'oyen-writer' ) }</h2>
			<p>{ __( 'The defaults work well for most blogs. You can change all of this later in Campaigns.', 'oyen-writer' ) }</p>
			<div className="abai-two">
				<div>
					<SelectControl label={ __( 'Tone', 'oyen-writer' ) } value={ s.tone } options={ TONES } onChange={ ( v ) => set( { tone: v } ) } __nextHasNoMarginBottom />
					<SelectControl
						label={ __( 'Length', 'oyen-writer' ) }
						value={ s.article_length }
						options={ [
							{ value: 'short', label: __( 'Short (about 800 words)', 'oyen-writer' ) },
							{ value: 'medium', label: __( 'Medium (about 1,500 words)', 'oyen-writer' ) },
							{ value: 'long', label: __( 'Long (about 2,500 words)', 'oyen-writer' ) },
						] }
						onChange={ ( v ) => set( { article_length: v } ) }
						__nextHasNoMarginBottom
					/>
					<ToggleControl label={ __( 'Add images', 'oyen-writer' ) } checked={ s.images_enabled } onChange={ ( v ) => set( { images_enabled: v } ) } __nextHasNoMarginBottom />
					{ s.images_enabled && (
						<>
							<SelectControl
								label={ __( 'Images per article', 'oyen-writer' ) }
								value={ String( s.images_per_article ) }
								options={ [ 1, 2, 3, 4 ].map( ( n ) => ( { value: String( n ), label: String( n ) } ) ) }
								onChange={ ( v ) => set( { images_per_article: Number( v ) } ) }
								__nextHasNoMarginBottom
							/>
							<SelectControl
								label={ __( 'Image style', 'oyen-writer' ) }
								value={ s.image_style }
								options={ [
									{ value: 'auto', label: __( 'Automatic: a look to suit each article (recommended)', 'oyen-writer' ) },
									{ value: 'photo', label: __( 'Photos only', 'oyen-writer' ) },
									{ value: 'illustration', label: __( 'Illustrations only', 'oyen-writer' ) },
									{ value: 'flat_vector', label: __( 'Flat vector graphics only', 'oyen-writer' ) },
									{ value: 'watercolor', label: __( 'Watercolor only', 'oyen-writer' ) },
									{ value: 'minimal_3d', label: __( 'Minimal 3D only', 'oyen-writer' ) },
								] }
								onChange={ ( v ) => set( { image_style: v } ) }
								__nextHasNoMarginBottom
							/>
						</>
					) }
					<details className="abai-advanced">
						<summary>{ __( 'Kinds of articles', 'oyen-writer' ) }</summary>
						{ TYPES.map( ( [ value, label ] ) => (
							<CheckboxControl key={ value } label={ label } checked={ s.article_types.includes( value ) } onChange={ () => toggleType( value ) } __nextHasNoMarginBottom />
						) ) }
					</details>
				</div>
				<div>
					<fieldset className="abai-fieldset abai-days">
						<legend>{ __( 'Autopilot days', 'oyen-writer' ) }</legend>
						{ DAYS.map( ( [ d, label ] ) => (
							<CheckboxControl key={ d } label={ label } checked={ s.publish_days.includes( d ) } onChange={ () => toggleDay( d ) } __nextHasNoMarginBottom />
						) ) }
					</fieldset>
					<TextControl label={ __( 'Time', 'oyen-writer' ) } type="time" value={ s.publish_time_local } onChange={ ( v ) => set( { publish_time_local: v } ) } help={ sprintf( /* translators: %s: timezone */ __( 'In your site timezone (%s).', 'oyen-writer' ), s.timezone ) } __nextHasNoMarginBottom />
					<fieldset className="abai-fieldset abai-mode">
						<legend>{ __( 'When an article arrives', 'oyen-writer' ) }</legend>
						<label className={ 'abai-mode__opt' + ( s.publish_mode === 'draft' ? ' is-selected' : '' ) }>
							<input type="radio" name="abai-mode" checked={ s.publish_mode === 'draft' } onChange={ () => set( { publish_mode: 'draft' } ) } />
							<span><strong>{ __( 'Save as a draft', 'oyen-writer' ) }</strong> { __( 'Read it, then press Publish. Recommended to start.', 'oyen-writer' ) }</span>
						</label>
						<label className={ 'abai-mode__opt' + ( s.publish_mode === 'publish' ? ' is-selected' : '' ) }>
							<input type="radio" name="abai-mode" checked={ s.publish_mode === 'publish' } onChange={ () => set( { publish_mode: 'publish' } ) } />
							<span><strong>{ __( 'Publish automatically', 'oyen-writer' ) }</strong> { __( 'It goes live the moment it arrives. Articles that do not pass our checks are still saved as drafts.', 'oyen-writer' ) }</span>
						</label>
					</fieldset>
					{ ! status.free_article?.used && <p className="description abai-mode__note">{ __( 'Your free article arrives as a draft, so you can read it before it goes live.', 'oyen-writer' ) }</p> }
					<Preview s={ s } />
				</div>
			</div>
			<p className="abai-nav">
				<Button variant="tertiary" onClick={ onBack }>{ __( 'Back', 'oyen-writer' ) }</Button>{ ' ' }
				<Button variant="primary" onClick={ onNext } isBusy={ saving } disabled={ saving }>{ __( 'Save and see article ideas', 'oyen-writer' ) }</Button>
			</p>
		</>
	);
}

function ScoreRing( { value, label } ) {
	const v = Math.max( 0, Math.min( 100, Math.round( value ) ) );
	const band = v >= 80 ? 'is-great' : v >= 60 ? 'is-ok' : 'is-low';
	const r = 26;
	const c = 2 * Math.PI * r;
	return (
		<div className={ 'abai-ring ' + band } role="img" aria-label={ sprintf( /* translators: 1: score name, 2: score out of 100 */ __( '%1$s score %2$d out of 100', 'oyen-writer' ), label, v ) }>
			<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
				<circle cx="32" cy="32" r={ r } className="abai-ring__track" />
				<circle cx="32" cy="32" r={ r } className="abai-ring__bar" strokeDasharray={ `${ ( v / 100 ) * c } ${ c }` } transform="rotate(-90 32 32)" />
			</svg>
			<span className="abai-ring__n">{ v }</span>
			<span className="abai-ring__l">{ label }</span>
		</div>
	);
}

function QualityReport( { report } ) {
	if ( ! report ) {
		return null;
	}
	const scores = report.llm?.scores || {};
	const failed = ( report.deterministic?.checks || [] ).filter( ( c ) => ! c.ok );
	const seo = report.seo;
	const passedSeo = seo ? seo.checks.filter( ( c ) => c.ok ).length : 0;
	return (
		<div className="abai-report">
			<div className="abai-scores">
				<ScoreRing value={ report.score } label={ __( 'Quality', 'oyen-writer' ) } />
				{ seo && <ScoreRing value={ seo.score } label={ __( 'SEO', 'oyen-writer' ) } /> }
				<p className="abai-scores__note">
					{ seo
						? __( 'Checked automatically after writing: structure, facts, readability and search setup.', 'oyen-writer' )
						: __( 'Checked automatically after writing.', 'oyen-writer' ) }
				</p>
			</div>
			{ report.llm?.summary && <p><em>{ report.llm.summary }</em></p> }
			<ul className="abai-chips-row">
				{ Object.entries( scores ).map( ( [ k, v ] ) => (
					<li key={ k }>{ k.charAt( 0 ).toUpperCase() + k.slice( 1 ) } <strong>{ v }/10</strong></li>
				) ) }
			</ul>
			{ seo && (
				<details className="abai-seo">
					<summary>
						{ sprintf(
							/* translators: 1: passed checks, 2: total checks */
							__( 'SEO checklist: %1$d of %2$d passed', 'oyen-writer' ),
							passedSeo,
							seo.checks.length
						) }
					</summary>
					<ul>
						{ seo.checks.map( ( c ) => (
							<li key={ c.id } className={ c.ok ? 'is-ok' : 'is-miss' }>
								<span className="abai-seo__mark" aria-hidden="true">{ c.ok ? '✓' : '!' }</span>
								<span>
									<strong>{ c.label }</strong> <span className="description">({ c.detail })</span>
									{ ! c.ok && c.tip && <span className="abai-seo__tip">{ c.tip }</span> }
								</span>
							</li>
						) ) }
					</ul>
				</details>
			) }
			{ failed.length > 0 && (
				<>
					<h4>{ __( 'Worth a look', 'oyen-writer' ) }</h4>
					<ul>{ failed.map( ( c ) => <li key={ c.id }>{ c.detail }</li> ) }</ul>
				</>
			) }
		</div>
	);
}

/** What a plan would give this owner, in one honest line for the "ready" screen. */
function PlanNudge( { status, onPlans, onHome } ) {
	const open = status.billing?.open !== false;
	const plans = status.billing?.offer?.writer?.filter( ( p ) => ! p.many_sites ).map( ( p ) => ( { price_monthly_usd: p.monthly_usd } ) ) || status.plans || [];
	const cheapest = plans.length ? Math.min( ...plans.map( ( p ) => p.price_monthly_usd ) ) : null;
	return (
		<div className="abai-nudge">
			<div>
				<h3>{ open ? __( 'Like it? Get articles like this on your schedule', 'oyen-writer' ) : __( 'Like it? Plans open soon', 'oyen-writer' ) }</h3>
				<p>
					{ open && cheapest !== null
						? sprintf(
								/* translators: %s: lowest monthly price, for example $2.99 */
								__( 'Plans start at %s a month. Autopilot writes and delivers new articles on the days you picked. Cancel any time; your posts stay.', 'oyen-writer' ),
								money( cheapest )
						  )
						: __( 'Plans with articles like this one, on your schedule, open soon. Your free article stays yours either way.', 'oyen-writer' ) }
				</p>
			</div>
			<p className="abai-nav">
				<Button variant="primary" onClick={ onPlans }>{ open ? __( 'Choose a plan', 'oyen-writer' ) : __( 'See what the plans include', 'oyen-writer' ) }</Button>{ ' ' }
				<Button variant="tertiary" onClick={ onHome }>{ __( 'Go to Home', 'oyen-writer' ) }</Button>
			</p>
		</div>
	);
}

/** Step 5: the free article, written live, then the result with its report and the next step. */
function GenerateStep( { status, refresh, onFinished } ) {
	const freeUsed = !! status.free_article?.used && ! status.free_article?.article_id;
	const [ articleId, setArticleId ] = useState( status.free_article?.article_id || null );
	const [ error, setError ] = useState( '' );
	const [ article, setArticle ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ slow, setSlow ] = useState( false );
	const [ attempt, setAttempt ] = useState( 0 );
	// The walkthrough, to watch while the first article is written (the site is connected by now).
	const video = useHeroVideo( !! status.connected );

	// Start the free article (again, if the owner pressed Try again after a failure).
	useEffect( () => {
		if ( freeUsed || ( articleId && attempt === 0 ) ) {
			return;
		}
		( async () => {
			setError( '' );
			try {
				const r = await api.post( '/free-article' );
				setArticle( null );
				setArticleId( r.article_id );
			} catch ( e ) {
				setError( errorMessage( e ) );
			}
		} )();
	}, [ attempt ] ); // eslint-disable-line react-hooks/exhaustive-deps

	const finished = article && [ 'delivered', 'held', 'failed' ].includes( article.status );
	const load = async () => {
		if ( ! articleId ) {
			return;
		}
		try {
			setArticle( await api.get( `/articles/${ articleId }` ) );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
	};
	useEffect( () => {
		load();
	}, [ articleId ] ); // eslint-disable-line react-hooks/exhaustive-deps
	usePolling( load, 4000, !! articleId && ! finished, { maxMs: 10000, limitMs: 30 * 60 * 1000, onTimeout: () => setSlow( true ) } );
	// While it is "ready" the push may not have reached the site (localhost, firewalls); fetching completes it.
	usePolling( () => api.post( '/pull' ).catch( () => {} ), 8000, article?.status === 'ready', { maxMs: 20000, limitMs: 15 * 60 * 1000 } );
	// Most articles take 1 to 3 minutes. After 5, say so and let the owner leave.
	useEffect( () => {
		if ( ! articleId || finished ) {
			return undefined;
		}
		const t = setTimeout( () => setSlow( true ), 5 * 60 * 1000 );
		return () => clearTimeout( t );
	}, [ articleId, finished ] );

	const publishNow = async () => {
		setBusy( true );
		try {
			await api.post( '/publish', { wp_post_id: article.wp_post_id } );
			await load();
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};
	const toPlans = async () => {
		await refresh();
		onFinished( 'plans' );
	};
	const toHome = async () => {
		await refresh();
		onFinished();
	};

	if ( freeUsed ) {
		return (
			<>
				<h2 className="abai-step-title" tabIndex="-1">{ __( 'Your settings are saved', 'oyen-writer' ) }</h2>
				<p>{ __( 'Your account has already used its free article (it is one per account, across all your sites). Choose a plan and this site gets articles on the schedule you just set.', 'oyen-writer' ) }</p>
				<PlanNudge status={ status } onPlans={ toPlans } onHome={ toHome } />
			</>
		);
	}
	if ( error && ! article ) {
		return (
			<>
				<ErrorNotice message={ error } />
				<p className="abai-nav">
					<Button variant="primary" onClick={ () => setAttempt( ( n ) => n + 1 ) }>{ __( 'Try again', 'oyen-writer' ) }</Button>{ ' ' }
					<Button variant="tertiary" onClick={ toHome }>{ __( 'Go to Home', 'oyen-writer' ) }</Button>
				</p>
			</>
		);
	}
	if ( ! article ) {
		return <Loading label={ __( 'Starting your first article…', 'oyen-writer' ) } />;
	}

	if ( article.status === 'failed' ) {
		return (
			<>
				<h2 className="abai-step-title" tabIndex="-1">{ __( 'We could not finish your article', 'oyen-writer' ) }</h2>
				<p>{ __( 'Something went wrong while writing it. Your free article has not been used.', 'oyen-writer' ) }</p>
				<p className="abai-nav">
					<Button variant="primary" onClick={ () => setAttempt( ( n ) => n + 1 ) }>{ __( 'Try again', 'oyen-writer' ) }</Button>{ ' ' }
					<Button variant="tertiary" onClick={ toHome }>{ __( 'Go to Home', 'oyen-writer' ) }</Button>
				</p>
			</>
		);
	}

	if ( ! finished ) {
		const pct = STATUS_PROGRESS[ article.status ] || 5;
		const current = Math.max( 0, WRITING_STAGES.findIndex( ( s ) => s.status === article.status ) );
		return (
			<>
				<h2 className="abai-step-title" tabIndex="-1">{ __( 'Writing your first article…', 'oyen-writer' ) }</h2>
				{ article.title && <p className="abai-writing-title">{ article.title }</p> }
				<ol className="abai-stages" aria-live="polite">
					{ WRITING_STAGES.map( ( stage, i ) => {
						const state = i < current ? 'is-done' : i === current ? 'is-active' : '';
						return (
							<li key={ stage.status } className={ state } aria-current={ i === current ? 'step' : undefined }>
								<span className="abai-stages__dot" aria-hidden="true">{ i < current ? '✓' : '' }</span>
								{ stage.label }
								{ i < current && <span className="screen-reader-text"> { __( '(done)', 'oyen-writer' ) }</span> }
							</li>
						);
					} ) }
				</ol>
				<progress className="abai-progress" max="100" value={ pct } />
				{ slow ? (
					<div className="abai-slow">
						<p>{ __( 'This one is taking longer than usual. You do not need to wait here: it will appear in your Posts and in the Articles tab when it arrives.', 'oyen-writer' ) }</p>
						<Button variant="secondary" onClick={ toHome }>{ __( 'Go to Home', 'oyen-writer' ) }</Button>
					</div>
				) : (
					<p className="description">{ __( 'This usually takes 1 to 3 minutes. You can leave this page; the article will still arrive.', 'oyen-writer' ) }</p>
				) }
				{ video && (
					<div className="abai-wait-video">
						<h3>{ __( 'While you wait: see how it works', 'oyen-writer' ) }</h3>
						<HeroVideo video={ video } compact />
					</div>
				) }
			</>
		);
	}

	const held = article.status === 'held';
	const live = article.post_status === 'publish';
	return (
		<>
			<h2 className="abai-step-title" tabIndex="-1">{ held ? __( 'Your article is ready for review', 'oyen-writer' ) : __( 'Your first article is ready', 'oyen-writer' ) }</h2>
			{ held && <p>{ __( 'It did not quite pass all our checks, so we saved it as a draft for you to look over. It has not used your free article.', 'oyen-writer' ) }</p> }
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			<div className={ 'abai-result' + ( article.image_url ? '' : ' no-img' ) }>
				{ article.image_url && <img className="abai-result__img" src={ article.image_url } alt="" /> }
				<div className="abai-result__body">
					<p className="abai-result__state">
						{ live ? __( 'Published on your site', 'oyen-writer' ) : __( 'Saved as a draft on your site', 'oyen-writer' ) }
					</p>
					<h3 className="abai-result__title">{ article.title }</h3>
					<p className="description">
						{ sprintf( /* translators: %s: number of words */ _n( '%s word', '%s words', article.word_count || 0, 'oyen-writer' ), ( article.word_count || 0 ).toLocaleString() ) }
					</p>
					<p className="abai-nav">
						{ article.edit_url && <Button variant="primary" href={ article.edit_url }>{ live ? __( 'Open in the editor', 'oyen-writer' ) : __( 'Read and edit the draft', 'oyen-writer' ) }</Button> }{ ' ' }
						{ article.wp_post_id && ! live && ! held && (
							<Button variant="secondary" onClick={ publishNow } isBusy={ busy } disabled={ busy }>{ __( 'Publish now', 'oyen-writer' ) }</Button>
						) }{ ' ' }
						{ live && article.view_url && (
							<Button variant="secondary" href={ article.view_url } target="_blank" rel="noopener noreferrer">{ __( 'View on your site', 'oyen-writer' ) }</Button>
						) }
					</p>
				</div>
			</div>
			<QualityReport report={ article.quality_report } />
			<WatchHow place="firstArticle" />
			<PlanNudge status={ status } onPlans={ toPlans } onHome={ toHome } />
		</>
	);
}

const STEP_NAMES = [
	__( 'Connect', 'oyen-writer' ),
	__( 'First campaign', 'oyen-writer' ),
	__( 'Style', 'oyen-writer' ),
	__( 'Ideas', 'oyen-writer' ),
	__( 'First article', 'oyen-writer' ),
];
const DRAFT_KEY = 'abaiWizardDraft';

export default function Wizard( { status, refresh, onFinished, startStep, onConnected } ) {
	const profile = status.profile || {};
	const [ step, setStep ] = useState( startStep ?? ( status.connected ? 1 : 0 ) );
	const [ settings, setSettings ] = useState( () => {
		let draft = {};
		try {
			draft = JSON.parse( window.sessionStorage.getItem( DRAFT_KEY ) || '{}' ) || {};
		} catch ( e ) {
			draft = {};
		}
		// New campaigns start on "Save as a draft"; the owner can switch to "Publish automatically". The free article is
		// always delivered as a draft (the service sets that in the delivery).
		return {
			...DEFAULT_SETTINGS,
			...( status.settings || {} ),
			...draft,
			timezone: status.settings?.timezone || profile.timezone || 'UTC',
		};
	} );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const body = useRef( null );
	const set = ( patch ) => setSettings( ( prev ) => ( { ...prev, ...patch } ) );

	// Keep what was typed if the page reloads mid-setup (this browser tab only).
	useEffect( () => {
		try {
			window.sessionStorage.setItem( DRAFT_KEY, JSON.stringify( settings ) );
		} catch ( e ) {
			// storage blocked: nothing to do
		}
	}, [ settings ] );
	// Move keyboard and screen-reader focus to the new step's heading.
	useEffect( () => {
		const h = body.current?.querySelector( '.abai-step-title' );
		if ( h && step > 0 ) {
			h.focus();
		}
	}, [ step, saving ] );

	const saveThenIdeas = async () => {
		setSaving( true );
		setError( '' );
		try {
			await api.put( '/settings', settings );
			try {
				window.sessionStorage.removeItem( DRAFT_KEY );
			} catch ( e ) {
				// ignore
			}
			await refresh();
			setStep( 3 );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setSaving( false );
	};

	return (
		<div className={ 'abai-wizard' + ( step === 0 ? ' is-welcome' : '' ) } ref={ body }>
			{ step > 0 && <Stepper step={ step } names={ STEP_NAMES } /> }
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			{ step === 0 && <ConnectStep pending={ status.google_pending } onDone={ async () => { if ( onConnected ) { await onConnected(); } else { await refresh(); setStep( 1 ); } } } /> }
			{ step > 0 && (
				<Card className="abai-wizard__card">
					<CardBody>
						{ step === 1 && <BlogStep status={ status } s={ settings } set={ set } onNext={ () => setStep( 2 ) } /> }
						{ step === 2 && <StyleStep status={ status } s={ settings } set={ set } saving={ saving } onBack={ () => setStep( 1 ) } onNext={ saveThenIdeas } /> }
						{ step === 3 && <IdeasStep freeUsed={ !! status.free_article?.used && ! status.free_article?.article_id } onBack={ () => setStep( 2 ) } onNext={ () => setStep( 4 ) } /> }
						{ step === 4 && <GenerateStep status={ status } refresh={ refresh } onFinished={ onFinished } /> }
					</CardBody>
				</Card>
			) }
		</div>
	);
}

export { QualityReport };
