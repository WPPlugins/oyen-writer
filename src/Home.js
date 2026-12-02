/**
 * Home (0.5.0): what comes next, recent posts and the month's use, how-to links, and one dismissible note about the
 * separate Oyen Care plugin. Everything comes from the one status call (no extra requests on Home, spec 8.3).
 */
import { useState } from '@wordpress/element';
import { Button, Notice } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, PLAN_LABELS, Panel, St, STATUS_LABELS, SITE_URL, formatDate, money } from './common';
import { lessonFor } from './lessons';

/** The strip at the top of Home: this site and its plain status words. */
function SiteStrip( { status, articles } ) {
	const name = status.site?.name || status.profile?.title || '';
	const url = ( status.site?.url || status.profile?.url || '' ).replace( /^https?:\/\//, '' ).replace( /\/$/, '' );
	return (
		<div className="abai-panel abai-sitestrip">
			<div className="abai-sitestrip__who">
				<span className="abai-av" aria-hidden="true">{ ( name[ 0 ] || 'W' ).toUpperCase() }</span>
				<div>
					<strong>{ name }</strong>
					<div className="abai-muted abai-small">{ url }</div>
				</div>
			</div>
			<div className="abai-sitestrip__st">
				<St { ...articles } label={ __( 'Articles:', 'oyen-writer' ) } />
			</div>
		</div>
	);
}

function ArticlesPanel( { status, goTo, onWriteFree } ) {
	const recent = status.recent_articles || [];
	const usage = status.usage || {};
	const plan = status.plan || {};
	const next = status.next_article;
	const pct = usage.limit ? Math.min( 100, Math.round( ( usage.used / usage.limit ) * 100 ) ) : 0;
	// Only decides which message to show. Nothing is locked here: "Turn on autopilot" is always offered and the
	// service answers if the account's plan does not include it (AutopilotLine shows that answer with See plans).
	const schedulerOn = !! plan.scheduler_enabled;
	// After the free article: an upgrade card with the real prices (from the service), hidden for 7 days by "Not now".
	const offer = status.billing?.offer;
	const starterPrice = offer?.writer?.find( ( p ) => p.id === 'starter' )?.monthly_usd || ( status.plans || [] ).find( ( p ) => p.id === 'starter' )?.price_monthly_usd || null;
	const [ upsellHidden, setUpsellHidden ] = useState( () => {
		try {
			const at = Number( window.localStorage.getItem( 'abai_upsell_hidden' ) || 0 );
			return at > 0 && Date.now() - at < 7 * 24 * 3600 * 1000;
		} catch ( e ) {
			return false;
		}
	} );
	return (
		<Panel
			icon="articles"
			eyebrow={ __( 'Oyen Writer', 'oyen-writer' ) }
			title={ __( 'Your articles', 'oyen-writer' ) }
			id="abai-h-art"
			action={ <Button variant="tertiary" size="compact" onClick={ () => goTo( 'articles', 'published' ) }>{ __( 'See all', 'oyen-writer' ) }</Button> }
		>
			{ status.free_article?.available ? (
				<div className="abai-nextpost">
					<p className="abai-eyebrow">{ __( 'Your free article', 'oyen-writer' ) }</p>
					<p className="abai-nextpost__t">{ __( 'See what Oyen writes for your blog', 'oyen-writer' ) }</p>
					<div className="abai-btnrow">
						<span className="abai-muted abai-small">{ __( 'Takes a minute or two and arrives as a draft you can read first.', 'oyen-writer' ) }</span>
						<Button variant="primary" size="compact" onClick={ onWriteFree }>{ __( 'Write my free article', 'oyen-writer' ) }</Button>
					</div>
				</div>
			) : next && status.autopilot?.enabled ? (
				<div className="abai-nextpost">
					<div className="abai-row is-between">
						<p className="abai-eyebrow">{ sprintf( /* translators: %s: date and time */ __( 'Coming next · %s', 'oyen-writer' ), formatDate( next.at, status.settings?.timezone ) ) }</p>
						{ next.campaign_name && <span className="abai-chip">{ next.campaign_name }</span> }
					</div>
					<p className="abai-nextpost__t">{ next.title || __( 'A fresh topic, planned when it is time', 'oyen-writer' ) }</p>
					<div className="abai-btnrow">
						<span className="abai-muted abai-small">{ __( 'Change the topic or its order until then.', 'oyen-writer' ) }</span>
						<Button variant="secondary" size="compact" onClick={ () => goTo( 'articles', 'queue' ) }>{ __( 'See the queue', 'oyen-writer' ) }</Button>
					</div>
				</div>
			) : ! schedulerOn && status.free_article?.used && ! upsellHidden ? (
				<div className="abai-nextpost abai-upsell">
					<p className="abai-eyebrow">{ __( 'Your free article is in', 'oyen-writer' ) }</p>
					<p className="abai-nextpost__t">
						{ starterPrice
							? sprintf( /* translators: %s: monthly price */ __( 'Keep it going: 10 articles a month on autopilot for %s/month', 'oyen-writer' ), money( starterPrice ) )
							: __( 'Keep it going: new articles every week, on autopilot', 'oyen-writer' ) }
					</p>
					<ul className="abai-upsell__list">
						<li>{ __( 'Written, checked and published on the days you choose', 'oyen-writer' ) }</li>
						<li>{ __( 'Write any topic now, whenever you need one', 'oyen-writer' ) }</li>
					</ul>
					<div className="abai-btnrow">
						<Button variant="primary" onClick={ () => goTo( 'plans' ) }>{ __( 'Choose a plan', 'oyen-writer' ) }</Button>
						<Button
							variant="tertiary"
							onClick={ () => {
								setUpsellHidden( true );
								try {
									window.localStorage.setItem( 'abai_upsell_hidden', String( Date.now() ) );
								} catch ( e ) {
									// storage blocked: hidden for this visit only
								}
							} }
						>
							{ __( 'Not now', 'oyen-writer' ) }
						</Button>
					</div>
					<p className="abai-muted abai-small abai-upsell__fine">{ __( 'Cancel any time. Your articles always stay on your site.', 'oyen-writer' ) }</p>
				</div>
			) : (
				<div className="abai-nextpost is-quiet">
					<p className="abai-eyebrow">{ __( 'Coming next', 'oyen-writer' ) }</p>
					<p className="abai-nextpost__t">{ schedulerOn ? __( 'Autopilot is paused', 'oyen-writer' ) : __( 'Put your blog on autopilot', 'oyen-writer' ) }</p>
					<div className="abai-btnrow">
						<span className="abai-muted abai-small">{ __( 'Turn it on and new articles arrive on the days you choose.', 'oyen-writer' ) }</span>
						<Button variant="primary" size="compact" onClick={ () => goTo( 'articles', 'queue' ) }>{ __( 'Turn on autopilot', 'oyen-writer' ) }</Button>
					</div>
				</div>
			) }
			<h3 className="abai-subh">{ __( 'Recent', 'oyen-writer' ) }</h3>
			{ recent.length ? (
				<ul className="abai-posts">
					{ recent.map( ( a ) => (
						<li key={ a.id }>
							<span className={ 'abai-posts__thumb t' + ( ( a.id.charCodeAt( 0 ) % 4 ) + 1 ) } aria-hidden="true" />
							<div>
								<span className="abai-posts__t">{ a.title || __( 'Untitled', 'oyen-writer' ) }</span>
								<span className="abai-posts__m">
									{ a.delivered_at ? sprintf( /* translators: %s: date */ __( 'Arrived %s', 'oyen-writer' ), formatDate( a.delivered_at ) ) : STATUS_LABELS[ a.status ] || a.status }
									{ a.word_count ? ' · ' + sprintf( /* translators: %s: words */ __( '%s words', 'oyen-writer' ), Number( a.word_count ).toLocaleString() ) : '' }
									{ a.quality_score ? ' · ' + sprintf( /* translators: %d: score */ __( 'quality %d', 'oyen-writer' ), Math.round( a.quality_score ) ) : '' }
								</span>
							</div>
						</li>
					) ) }
				</ul>
			) : (
				<p className="abai-muted">{ __( 'Your articles appear here, each with a quality score and an SEO checklist.', 'oyen-writer' ) }</p>
			) }
			<div className="abai-panel__foot">
				<div className="abai-meterrow">
					<div className="abai-meterrow__top">
						<span>
							{ usage.limit === null
								? __( 'Custom plan', 'oyen-writer' )
								: sprintf( /* translators: 1: used, 2: limit */ __( '%1$d of %2$d articles used', 'oyen-writer' ), usage.used || 0, usage.limit || 0 ) }
						</span>
						<span>{ usage.period_end ? sprintf( /* translators: %s: date */ __( 'resets %s', 'oyen-writer' ), formatDate( usage.period_end ) ) : plan.quota_window === 'lifetime' ? __( 'your free article', 'oyen-writer' ) : '' }</span>
					</div>
					<div className="abai-meter"><span style={ { width: pct + '%' } } /></div>
				</div>
				<Button variant="tertiary" size="compact" onClick={ () => goTo( 'plans' ) }>
					{ sprintf( /* translators: %s: plan name */ __( '%s plan', 'oyen-writer' ), PLAN_LABELS[ plan.id ] || plan.name || '' ) }
				</Button>
			</div>
		</Panel>
	);
}

/** "Make Oyen yours": three short link-outs to the how-to library (no embedded video). */
function Learn() {
	const items = [
		[ 'campaigns', __( 'Add your own topics', 'oyen-writer' ), __( 'so the next articles are exactly what you want.', 'oyen-writer' ) ],
		[ 'monetize', __( 'Earn from your blog', 'oyen-writer' ), __( 'with Amazon links and AdSense.', 'oyen-writer' ) ],
		[ 'dashboard', __( 'Run several sites', 'oyen-writer' ), __( 'from one dashboard.', 'oyen-writer' ) ],
	];
	return (
		<Panel className="is-soft" title={ __( 'Make Oyen yours', 'oyen-writer' ) } id="abai-h-learn">
			<ul className="abai-next">
				{ items.slice( 0, 3 ).map( ( [ place, link, rest ] ) => (
					<li key={ place }>
						<span className="abai-next__when">{ __( '1 min', 'oyen-writer' ) }</span>
						<span>
							<a href={ SITE_URL + '/how-to#' + lessonFor( place ).anchor } target="_blank" rel="noopener noreferrer">{ link }</a> { rest }
						</span>
					</li>
				) ) }
			</ul>
		</Panel>
	);
}

const CARE_INFO_KEY = 'abai_care_info_hidden';
const CARE_URL = 'https://writer.oyenstudios.com/care';

/**
 * One small, dismissible note: backups are a separate plugin now. Information only (no prices, nothing locked);
 * "Hide" is remembered in this browser.
 */
function CareInfo() {
	const [ hidden, setHidden ] = useState( () => {
		try {
			return window.localStorage.getItem( CARE_INFO_KEY ) === '1';
		} catch ( e ) {
			return false;
		}
	} );
	if ( hidden ) {
		return null;
	}
	const hide = () => {
		setHidden( true );
		try {
			window.localStorage.setItem( CARE_INFO_KEY, '1' );
		} catch ( e ) {
			// storage blocked: hidden for this visit only
		}
	};
	return (
		<section className="abai-panel is-soft abai-careinfo" aria-labelledby="abai-h-careinfo">
			<div className="abai-row is-between">
				<h3 className="abai-panel__h" id="abai-h-careinfo">{ __( 'Backups and safe updates', 'oyen-writer' ) }</h3>
				<Button variant="tertiary" size="compact" onClick={ hide } label={ __( 'Hide this note', 'oyen-writer' ) }>{ __( 'Hide', 'oyen-writer' ) }</Button>
			</div>
			<p className="abai-muted">{ __( 'Oyen Care is a separate plugin from Oyen Studios that backs up your site and runs safe updates.', 'oyen-writer' ) }</p>
			<p>
				<a href={ CARE_URL } target="_blank" rel="noopener noreferrer">
					{ __( 'Learn about Oyen Care', 'oyen-writer' ) }
					<span className="screen-reader-text">{ __( '(opens in a new tab)', 'oyen-writer' ) }</span>
				</a>
			</p>
		</section>
	);
}

/** Articles not set up yet (for example after the wizard was left early): one card that starts it. */
function SetUpArticles( { onArticlesPath } ) {
	return (
		<Panel className="abai-turnon" icon="articles" eyebrow={ __( 'Oyen Writer', 'oyen-writer' ) } title={ __( 'Articles are not set up yet', 'oyen-writer' ) } id="abai-h-art-off">
			<p className="abai-muted">{ __( 'Tell Oyen what your blog is about and it writes an article with images, checked for quality and SEO. Your first one is free, no card needed.', 'oyen-writer' ) }</p>
			<div className="abai-btnrow">
				<Button variant="primary" onClick={ onArticlesPath }>{ __( 'Set up articles', 'oyen-writer' ) }</Button>
				<span className="abai-muted abai-small">{ __( 'About 5 minutes', 'oyen-writer' ) }</span>
			</div>
		</Panel>
	);
}

/** Plain status word for articles (the same words as the dashboard). */
function articlesStatus( status ) {
	const schedulerOn = !! status.plan?.scheduler_enabled;
	if ( ! status.settings ) {
		return { tone: 'off', word: __( 'Not set up', 'oyen-writer' ) };
	}
	if ( ! schedulerOn && ! status.autopilot?.enabled ) {
		return { tone: 'off', word: status.free_article?.used ? __( 'Free article used', 'oyen-writer' ) : __( 'Free', 'oyen-writer' ) };
	}
	if ( ! status.autopilot?.enabled ) {
		return { tone: 'off', word: __( 'Paused', 'oyen-writer' ) };
	}
	return {
		tone: status.next_article ? 'ok' : 'warn',
		word: __( 'On', 'oyen-writer' ),
		detail: status.next_article ? sprintf( /* translators: %s: date */ __( 'next %s', 'oyen-writer' ), formatDate( status.next_article.at, status.settings?.timezone ) ) : __( 'no campaign active', 'oyen-writer' ),
	};
}

export default function Home( { status, refresh, goTo, onWriteFree, onArticlesPath } ) {
	const [ busy, setBusy ] = useState( false );
	const [ checked, setChecked ] = useState( '' );
	const [ err, setErr ] = useState( '' );
	const articlesOn = !! status.settings;

	const refreshNow = async () => {
		setBusy( true );
		setErr( '' );
		try {
			const r = await api.post( '/pull' );
			setChecked( r.delivered ? sprintf( /* translators: %d: articles */ _n( '%d new article arrived.', '%d new articles arrived.', r.delivered, 'oyen-writer' ), r.delivered ) : __( 'Up to date.', 'oyen-writer' ) );
			await refresh( true );
		} catch ( e ) {
			setErr( errorMessage( e ) );
		}
		setBusy( false );
	};

	const line = [];
	if ( articlesOn && status.autopilot?.enabled && status.next_article ) {
		line.push( sprintf( /* translators: %s: date and time */ __( 'Your next article goes out %s.', 'oyen-writer' ), formatDate( status.next_article.at, status.settings?.timezone ) ) );
	}

	return (
		<div className="abai-home">
			<header className="abai-tabhead">
				<div>
					<h2 className="abai-tabhead__h abai-serif">{ line.length ? __( 'Everything is running.', 'oyen-writer' ) : __( 'Welcome to Oyen.', 'oyen-writer' ) }</h2>
					<p className="abai-tabhead__sub">{ line.length ? line.join( ' ' ) : __( 'Here is what Oyen does for this site, and what to do next.', 'oyen-writer' ) }</p>
				</div>
				<div className="abai-btnrow">
					{ checked && <span className="abai-inline-ok" role="status">{ checked }</span> }
					<Button variant="secondary" size="compact" onClick={ refreshNow } isBusy={ busy } disabled={ busy }>{ __( 'Refresh', 'oyen-writer' ) }</Button>
				</div>
			</header>
			{ ( status.messages || [] ).filter( ( m ) => m.code !== 'settings_incomplete' ).map( ( m ) => (
				<Notice key={ m.code } status={ m.level === 'info' ? 'info' : m.level } isDismissible={ false }>{ m.text }</Notice>
			) ) }
			<ErrorNotice message={ err } onDismiss={ () => setErr( '' ) } />
			<SiteStrip status={ status } articles={ articlesStatus( status ) } />
			<div className="abai-grid is-main">
				{ articlesOn ? <ArticlesPanel status={ status } goTo={ goTo } onWriteFree={ onWriteFree } /> : <SetUpArticles onArticlesPath={ onArticlesPath } /> }
				<div className="abai-vstack">
					<Learn />
					<CareInfo />
				</div>
			</div>
			<p className="abai-home__foot">
				{ __( 'Something missing, or an article you did not like?', 'oyen-writer' ) }{ ' ' }
				<button type="button" className="abai-textbtn" onClick={ () => goTo( 'help' ) }>{ __( 'Tell us in Help', 'oyen-writer' ) }</button>
			</p>
		</div>
	);
}


