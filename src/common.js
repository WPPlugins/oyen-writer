import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { Notice, Spinner } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { DEFAULT_VIDEO } from './video-default';
import { lessonFor } from './lessons';

/**
 * Load the dashboard state, with a manual refresh. The site caches the service's answer for 5 minutes and clears it
 * after any change made here, so a normal refresh() is cheap; refresh( true ) asks the service again (a job the owner
 * started, a checkout in another tab, the Refresh button).
 */
export function useStatus() {
	const [ status, setStatus ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ errorCode, setErrorCode ] = useState( '' );
	const refresh = useCallback( async ( fresh = false ) => {
		try {
			const data = await api.get( fresh === true ? '/status?fresh=1' : '/status' );
			setStatus( data );
			setError( '' );
			setErrorCode( '' );
			return data;
		} catch ( e ) {
			setError( errorMessage( e ) );
			setErrorCode( ( e && e.code ) || '' );
			return null;
		}
	}, [] );
	useEffect( () => {
		refresh();
	}, [ refresh ] );
	return { status, error, errorCode, refresh };
}

/**
 * Run `fn` while `active` is true. Only for a job the owner started (writing an article, a
 * checkout in another tab): never as background polling (request budget, spec 8.3). One call at a time, nothing at
 * all while the browser tab is hidden, backing off (5 s, 10 s, 20 s, then every 30 s by default) and stopping after
 * 10 minutes (then `onTimeout` runs, and the screen offers a "Check again" button).
 *
 * @param {Function} fn     Called each round; may return a promise.
 * @param {number}   ms     First delay.
 * @param {boolean}  active Polls only while true.
 * @param {Object}   opts   { maxMs (default 30 s), limitMs (default 10 min), onTimeout }.
 */
export function usePolling( fn, ms, active, opts = {} ) {
	const saved = useRef( fn );
	saved.current = fn;
	const savedOpts = useRef( opts );
	savedOpts.current = opts;
	useEffect( () => {
		if ( ! active ) {
			return undefined;
		}
		const { maxMs = 30000, limitMs = POLL_LIMIT_MS } = savedOpts.current;
		const started = Date.now();
		let delay = ms;
		let timer = null;
		let stopped = false;
		const schedule = () => {
			if ( ! stopped ) {
				timer = setTimeout( tick, delay );
			}
		};
		const tick = async () => {
			if ( stopped ) {
				return;
			}
			if ( limitMs && Date.now() - started > limitMs ) {
				stopped = true;
				if ( savedOpts.current.onTimeout ) {
					savedOpts.current.onTimeout();
				}
				return;
			}
			if ( document.hidden ) {
				schedule(); // check again later without calling anything
				return;
			}
			try {
				await saved.current();
			} catch ( e ) {
				// The callback handles its own errors; a throw must not stop the loop.
			}
			delay = Math.min( maxMs, delay * 2 );
			schedule();
		};
		const onVisible = () => {
			if ( ! document.hidden && ! stopped ) {
				clearTimeout( timer );
				delay = ms; // back on the page: check promptly
				tick();
			}
		};
		document.addEventListener( 'visibilitychange', onVisible );
		schedule();
		return () => {
			stopped = true;
			clearTimeout( timer );
			document.removeEventListener( 'visibilitychange', onVisible );
		};
	}, [ ms, active ] );
}

/** Polls stop after 10 minutes (spec 8.3). */
export const POLL_LIMIT_MS = 10 * 60 * 1000;

/* ------------------------------------------------------------------ design kit (same family as the dashboard) */

/**
 * A plain status word with a coloured dot, like the dashboard: "Articles: On · next Tue 9:00".
 *
 * @param {Object} p Props: tone (ok|warn|bad|off|info), label, word, detail.
 */
export function St( { tone = 'ok', label, word, detail } ) {
	return (
		<span className={ 'abai-st is-' + tone }>
			{ label && <span className="abai-st__l">{ label } </span> }
			<b>{ word }</b>
			{ detail && <span className="abai-st__d"> · { detail }</span> }
		</span>
	);
}

/** A card in the dashboard style, with an optional eyebrow, title and right-hand action. */
export function Panel( { eyebrow, title, icon, action, className = '', children, id } ) {
	return (
		<section className={ 'abai-panel ' + className } aria-labelledby={ title && id ? id : undefined }>
			{ ( title || eyebrow || action ) && (
				<div className="abai-panel__head">
					<div className="abai-panel__title">
						{ icon && <span className="abai-prodicon" aria-hidden="true"><IconPen /></span> }
						<div>
							{ eyebrow && <p className="abai-eyebrow">{ eyebrow }</p> }
							{ title && <h2 className="abai-panel__h" id={ id }>{ title }</h2> }
						</div>
					</div>
					{ action }
				</div>
			) }
			{ children }
		</section>
	);
}

export const IconPen = () => (
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
);

/**
 * Ask the site for a single-use sign-in link to the account dashboard and open it in a new tab. The tab is opened
 * first (blank) so pop-up blockers allow it, then pointed at the link. Returns '' or an error message.
 */
export async function openDashboard() {
	const w = window.open( '', '_blank' );
	try {
		const r = await api.post( '/dashboard-link' );
		const u = new URL( r.url );
		if ( u.protocol !== 'https:' || ! /(^|\.)oyenstudios\.com$|\.test$/.test( u.hostname ) ) {
			throw new Error( __( 'The dashboard link looked wrong, so it was not opened.', 'oyen-writer' ) );
		}
		if ( w ) {
			w.opener = null;
			w.location.href = u.href;
		} else {
			window.location.href = u.href;
		}
		return '';
	} catch ( e ) {
		if ( w ) {
			w.close();
		}
		return errorMessage( e );
	}
}

export function Loading( { label } ) {
	return (
		<p className="abai-loading">
			<Spinner /> { label || __( 'Loading…', 'oyen-writer' ) }
		</p>
	);
}

export function ErrorNotice( { message, onDismiss } ) {
	if ( ! message ) {
		return null;
	}
	return (
		<Notice status="error" isDismissible={ !! onDismiss } onRemove={ onDismiss }>
			{ message }
		</Notice>
	);
}

/** Hosts the plugin may open in a new tab: our website and Stripe's checkout and billing pages. */
const OPEN_HOSTS = [ 'checkout.stripe.com', 'billing.stripe.com' ];

/** Open a URL in a new tab safely (https only, and only our own website or Stripe). */
export function openTab( url ) {
	try {
		const u = new URL( url );
		const own = new URL( SITE_URL ).host;
		if ( u.protocol === 'https:' && ( u.host === own || OPEN_HOSTS.includes( u.host ) ) ) {
			// Without 'noopener' in the features window.open returns the tab (or null when a pop-up blocker stops it),
			// so callers can offer a plain link. The opener link is cut by hand.
			const w = window.open( u.href, '_blank' );
			if ( ! w ) {
				return false;
			}
			try {
				w.opener = null;
			} catch ( e ) {
				// ignore
			}
			return true;
		}
	} catch ( e ) {
		// not a URL
	}
	return false;
}

export const PLAN_LABELS = {
	free: __( 'Free', 'oyen-writer' ),
	starter: __( 'Starter', 'oyen-writer' ),
	growth: __( 'Growth', 'oyen-writer' ),
	pro: __( 'Pro', 'oyen-writer' ),
	agency: __( 'Agency', 'oyen-writer' ),
	scale: __( 'Scale', 'oyen-writer' ),
};

/** US-dollar amount in the reader's number format: 2.99 -> "$2.99", 4499 -> "$4,499". */
export function money( n ) {
	try {
		return new Intl.NumberFormat( undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 } ).format( n );
	} catch ( e ) {
		return n % 1 === 0 ? `$${ n }` : `$${ Number( n ).toFixed( 2 ) }`;
	}
}

export function formatDate( epochSeconds, timeZone ) {
	if ( ! epochSeconds ) {
		return '';
	}
	try {
		return new Intl.DateTimeFormat( undefined, {
			dateStyle: 'medium',
			timeStyle: 'short',
			...( timeZone ? { timeZone } : {} ),
		} ).format( new Date( epochSeconds * 1000 ) );
	} catch ( e ) {
		return new Date( epochSeconds * 1000 ).toLocaleString();
	}
}

export const STATUS_LABELS = {
	queued: __( 'Waiting to start', 'oyen-writer' ),
	researching: __( 'Researching the topic', 'oyen-writer' ),
	writing: __( 'Writing the article', 'oyen-writer' ),
	reviewing: __( 'Checking quality', 'oyen-writer' ),
	imaging: __( 'Creating images', 'oyen-writer' ),
	ready: __( 'Ready, delivering to your site', 'oyen-writer' ),
	delivered: __( 'Delivered', 'oyen-writer' ),
	held: __( 'Needs your review', 'oyen-writer' ),
	failed: __( 'Failed', 'oyen-writer' ),
};

/** Progress 0-100 for the generation screen. */
export const STATUS_PROGRESS = { queued: 5, researching: 20, writing: 50, reviewing: 75, imaging: 90, ready: 95, delivered: 100, held: 100 };

/** Images shipped with the plugin (plugin/assets). */
export const ASSETS = window.abaiConfig?.assetsUrl || '';

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The walkthrough video config, from our server through this site (GET /admin/video), so the video can be swapped
 * without a plugin update. The site answers "no video" until it is connected, and never contacts our server before
 * that. Returns null while loading or when there is no video.
 */
export function useHeroVideo( connected ) {
	const [ video, setVideo ] = useState( null );
	useEffect( () => {
		if ( ! connected ) {
			setVideo( null );
			return undefined;
		}
		let live = true;
		api.get( '/video' )
			.then( ( v ) => {
				if ( live ) {
					setVideo( v && typeof v.youtube_id === 'string' && YOUTUBE_ID.test( v.youtube_id ) ? v : null );
				}
			} )
			.catch( () => live && setVideo( null ) );
		return () => {
			live = false;
		};
	}, [ connected ] );
	return video;
}

/**
 * The player, inside the plugin: a local poster (nothing loads from YouTube yet) and, only after the owner presses
 * play, YouTube's privacy-enhanced player (youtube-nocookie.com). Chapter buttons start the video at that point.
 */
export function HeroVideo( { video, compact = false } ) {
	const [ start, setStart ] = useState( null );
	if ( ! video || ! YOUTUBE_ID.test( video.youtube_id || '' ) ) {
		return null;
	}
	const title = video.title || __( 'Oyen Writer walkthrough', 'oyen-writer' );
	const play = ( t ) => setStart( Math.max( 0, Math.floor( Number( t ) || 0 ) ) );
	const src =
		'https://www.youtube-nocookie.com/embed/' +
		video.youtube_id +
		'?autoplay=1&rel=0&modestbranding=1&playsinline=1' +
		( start ? '&start=' + start : '' );
	const chapters = Array.isArray( video.chapters ) ? video.chapters : [];
	const mins = video.duration_s ? Math.max( 1, Math.round( video.duration_s / 60 ) ) : 0;
	// The presenter still shipped with the plugin belongs to the bundled video only; any other video gets the mascot.
	const photo = video.youtube_id === DEFAULT_VIDEO.youtube_id ? DEFAULT_VIDEO.poster : '';
	return (
		<div className={ 'abai-video' + ( compact ? ' is-compact' : '' ) }>
			<div className="abai-video__frame">
				{ start === null ? (
					<button
						type="button"
						className={ 'abai-video__poster' + ( photo ? ' has-photo' : '' ) }
						onClick={ () => play( 0 ) }
						aria-label={ sprintf( /* translators: %s: video title */ __( 'Play the video: %s', 'oyen-writer' ), title ) }
					>
						{ photo ? (
							<img src={ ASSETS + photo } alt="" className="abai-video__photo" width="960" height="536" />
						) : (
							<img src={ ASSETS + 'cat-wave.webp' } alt="" className="abai-video__cat" />
						) }
						<span className="abai-video__play" aria-hidden="true">
							<svg width="28" height="28" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
						</span>
						<span className="abai-video__label" aria-hidden="true">
							<strong>{ title }</strong>
							{ mins > 0 && <span>{ sprintf( /* translators: %d: minutes */ _n( '%d minute', '%d minutes', mins, 'oyen-writer' ), mins ) }</span> }
						</span>
					</button>
				) : (
					<iframe
						key={ start }
						src={ src }
						title={ title }
						allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
						referrerPolicy="strict-origin-when-cross-origin"
						allowFullScreen
					/>
				) }
			</div>
			{ chapters.length > 0 && (
				<ul className="abai-video__chapters" aria-label={ __( 'Jump to a part of the video', 'oyen-writer' ) }>
					{ chapters.map( ( c ) => (
						<li key={ c.t + c.label }>
							<button type="button" className="abai-video__chapter" onClick={ () => play( c.t ) }>
								<span className="abai-video__t">{ Math.floor( c.t / 60 ) + ':' + String( c.t % 60 ).padStart( 2, '0' ) }</span> { c.label }
							</button>
						</li>
					) ) }
				</ul>
			) }
			<p className="abai-video__note">{ __( 'Pressing play loads the video from YouTube (youtube-nocookie.com).', 'oyen-writer' ) }</p>
		</div>
	);
}

/** Our website (documentation, contact, sample articles). One place to change when the real domain arrives. */
export const SITE_URL = 'https://writer.oyenstudios.com';

/**
 * "Watch how" for a lesson. It opens the matching lesson on our website in a new tab: nothing is loaded or sent from
 * this screen (the thumbnail ships inside the plugin, assets/lessons). place: a key of WATCH in lessons.js.
 * Default: a small card with the lesson's title card, so people see there is a video. small: the one-line link, for
 * button rows.
 */
export function WatchHow( { place, small = false } ) {
	const l = lessonFor( place );
	const href = SITE_URL + '/how-to#' + l.anchor;
	const sr = (
		<span className="screen-reader-text">{ ' ' + __( '(opens in a new tab)', 'oyen-writer' ) }</span>
	);
	if ( small ) {
		return (
			<a className="abai-watch" href={ href } target="_blank" rel="noopener noreferrer" title={ l.title }>
				<span className="abai-watch__play" aria-hidden="true">
					<svg width="9" height="9" viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor" /></svg>
				</span>
				{ __( 'Watch how (1 min)', 'oyen-writer' ) }
				<span className="screen-reader-text">{ ': ' + l.title }</span>
				{ sr }
			</a>
		);
	}
	return (
		<a className="abai-watchcard" href={ href } target="_blank" rel="noopener noreferrer">
			<span className="abai-watchcard__img" aria-hidden="true">
				{ ASSETS && <img src={ ASSETS + 'lessons/' + l.anchor + '.webp' } alt="" width="112" height="63" loading="lazy" decoding="async" /> }
				<span className="abai-watchcard__play">
					<svg width="10" height="10" viewBox="0 0 24 24"><path d="M7 4v16l13-8z" fill="currentColor" /></svg>
				</span>
			</span>
			<span className="abai-watchcard__txt">
				<span className="abai-watchcard__k">{ __( 'Watch how · 1 min', 'oyen-writer' ) }</span>
				<span className="abai-watchcard__t">{ l.title }</span>
			</span>
			{ sr }
		</a>
	);
}

/** The heading row of a tab: title, short line, Watch-how link (watch = a WATCH place) and optional actions. */
export function TabHead( { title, sub, watch, children } ) {
	return (
		<header className="abai-tabhead">
			<div>
				<h2 className="abai-tabhead__h">{ title }</h2>
				{ sub && <p className="abai-tabhead__sub">{ sub }</p> }
			</div>
			{ ( children || watch ) && (
				<div className="abai-tabhead__side">
					{ children && <div className="abai-btnrow">{ children }</div> }
					{ watch && <WatchHow place={ watch } /> }
				</div>
			) }
		</header>
	);
}
