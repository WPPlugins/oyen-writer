/**
 * Admin app entry (0.5.0). Not connected: the welcome screen. Connected but not set up: the articles wizard (first
 * campaign, style, ideas, first free article). After that: Home · Campaigns · Articles · Plans · Help, with the account
 * items (Open dashboard, Disconnect this site) in the header menu.
 */
import { createRoot, useEffect, useRef, useState } from '@wordpress/element';
import { Button, Modal, Notice } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, Loading, SITE_URL, useStatus, ASSETS, openDashboard } from './common';
import Wizard from './Wizard';
import { lessonFor } from './lessons';
import Home from './Home';
import ArticlesTab, { CampaignsTab } from './ArticlesTab';
import { Help } from './Help';
import Plans from './Plans';
import './index.css';
import './kit.css';

const Logo = () => <img className="abai-head__logo" src={ ASSETS + 'cat-head.webp' } width="34" height="34" alt="" />;

/** "Disconnect this site": what happens, in plain words, before anything changes. */
function DisconnectModal( { status, onClose, refresh } ) {
	const [ busy, setBusy ] = useState( false );
	const [ err, setErr ] = useState( '' );
	const go = async () => {
		setBusy( true );
		setErr( '' );
		try {
			await api.post( '/disconnect' );
			await refresh();
		} catch ( e ) {
			setErr( errorMessage( e ) );
			setBusy( false );
		}
	};
	return (
		<Modal title={ __( 'Disconnect this site?', 'oyen-writer' ) } onRequestClose={ onClose } className="abai-modal">
			<p className="abai-modal__lead">
				{ sprintf(
					/* translators: %s: account email */
					__( 'This site stops working with your Oyen account (%s). Nothing on the site is deleted.', 'oyen-writer' ),
					status?.account?.email || ''
				) }
			</p>
			<ul className="abai-ticklist">
				<li>{ __( 'New articles stop. Every post already here stays as it is.', 'oyen-writer' ) }</li>
				<li>{ __( 'Your plan and bill are not changed, and its site slot is freed for another site. To stop paying, cancel on the Plans tab.', 'oyen-writer' ) }</li>
				<li>{ __( 'You can connect again any time with Continue with Google, with the same or another Google account.', 'oyen-writer' ) }</li>
			</ul>
			<ErrorNotice message={ err } />
			<div className="abai-btnrow is-end">
				<Button variant="secondary" onClick={ onClose } disabled={ busy }>{ __( 'Keep connected', 'oyen-writer' ) }</Button>
				<Button variant="primary" isDestructive className="abai-btn-danger" onClick={ go } isBusy={ busy } disabled={ busy }>{ __( 'Disconnect this site', 'oyen-writer' ) }</Button>
			</div>
		</Modal>
	);
}

/** The account menu in the header: who is signed in, Open dashboard, Disconnect this site. */
function AccountMenu( { status, refresh } ) {
	const [ open, setOpen ] = useState( false );
	const [ ask, setAsk ] = useState( false );
	const [ err, setErr ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const ref = useRef( null );
	const email = status?.account?.email || '';
	useEffect( () => {
		if ( ! open ) {
			return undefined;
		}
		const close = ( e ) => {
			if ( ref.current && ! ref.current.contains( e.target ) ) {
				setOpen( false );
			}
		};
		const esc = ( e ) => e.key === 'Escape' && setOpen( false );
		document.addEventListener( 'mousedown', close );
		document.addEventListener( 'keydown', esc );
		return () => {
			document.removeEventListener( 'mousedown', close );
			document.removeEventListener( 'keydown', esc );
		};
	}, [ open ] );
	const dash = async () => {
		setBusy( true );
		setErr( await openDashboard() );
		setBusy( false );
		setOpen( false );
	};
	return (
		<div className="abai-acct" ref={ ref }>
			<button type="button" className="abai-acct__btn" aria-haspopup="menu" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>
				<span className="abai-acct__av" aria-hidden="true">{ ( email[ 0 ] || 'O' ).toUpperCase() }</span>
				<span className="abai-acct__email">{ email || __( 'Account', 'oyen-writer' ) }</span>
				<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
			</button>
			{ open && (
				<div className="abai-acct__menu" role="menu">
					<p className="abai-acct__who">
						<span>{ __( 'Signed in as', 'oyen-writer' ) }</span>
						<strong>{ email }</strong>
					</p>
					<button type="button" role="menuitem" onClick={ dash } disabled={ busy }>
						{ __( 'Open dashboard', 'oyen-writer' ) }
						<small>{ __( 'All your sites, billing and team', 'oyen-writer' ) }</small>
					</button>
					<a role="menuitem" href={ SITE_URL + '/how-to#' + lessonFor( 'dashboard' ).anchor } target="_blank" rel="noopener noreferrer">
						{ __( 'Watch how the dashboard works (1 min)', 'oyen-writer' ) }
					</a>
					<span className="abai-acct__sep" role="separator" />
					<button type="button" role="menuitem" className="is-danger" onClick={ () => { setOpen( false ); setAsk( true ); } }>
						{ __( 'Disconnect this site…', 'oyen-writer' ) }
					</button>
				</div>
			) }
			{ err && <span className="abai-inline-error abai-acct__err" role="alert">{ err }</span> }
			{ ask && <DisconnectModal status={ status } refresh={ refresh } onClose={ () => setAsk( false ) } /> }
		</div>
	);
}

function Header( { status, refresh } ) {
	return (
		<header className="abai-head">
			<h1 className="abai-head__brand">
				<Logo />
				<span>
					{ __( 'Oyen Writer', 'oyen-writer' ) }
					<small>{ __( 'Articles for this site, on autopilot', 'oyen-writer' ) }</small>
				</span>
			</h1>
			<div className="abai-head__meta">
				{ status?.connected && refresh ? (
					<AccountMenu status={ status } refresh={ refresh } />
				) : (
					<a className="abai-head__link" href={ SITE_URL + '/how-to' } target="_blank" rel="noopener noreferrer">{ __( 'How-to videos', 'oyen-writer' ) }</a>
				) }
			</div>
		</header>
	);
}

/** The dashboard could not load. Never a dead end: retry, and if the service says this site is no longer connected, reconnect. */
function LoadFailed( { error, code, refresh } ) {
	const [ busy, setBusy ] = useState( false );
	const [ err, setErr ] = useState( '' );
	const revoked = code === 'abai_unauthorized' || code === 'unauthorized' || code === 'site_disconnected';
	const reconnect = async () => {
		setBusy( true );
		setErr( '' );
		try {
			await api.post( '/disconnect' );
			await refresh();
		} catch ( e ) {
			setErr( errorMessage( e ) );
		}
		setBusy( false );
	};
	const retry = async () => {
		setBusy( true );
		await refresh( true );
		setBusy( false );
	};
	return (
		<div className="abai-failed">
			<ErrorNotice message={ revoked ? __( 'This site is no longer connected to your Oyen account (it may have been removed on the website). Your posts are safe. Connect again to continue.', 'oyen-writer' ) : error } />
			<ErrorNotice message={ err } />
			<p className="abai-btnrow">
				{ revoked ? (
					<Button variant="primary" onClick={ reconnect } isBusy={ busy } disabled={ busy }>{ __( 'Connect again', 'oyen-writer' ) }</Button>
				) : (
					<Button variant="primary" onClick={ retry } isBusy={ busy } disabled={ busy }>{ __( 'Try again', 'oyen-writer' ) }</Button>
				) }
				<Button variant="tertiary" href={ SITE_URL + '/contact' } target="_blank" rel="noopener noreferrer">{ __( 'Contact support', 'oyen-writer' ) }</Button>
			</p>
		</div>
	);
}

const TABS = [
	{ name: 'home', title: __( 'Home', 'oyen-writer' ) },
	{ name: 'campaigns', title: __( 'Campaigns', 'oyen-writer' ) },
	{ name: 'articles', title: __( 'Articles', 'oyen-writer' ) },
	{ name: 'plans', title: __( 'Plans', 'oyen-writer' ) },
	{ name: 'help', title: __( 'Help', 'oyen-writer' ) },
];
const OLD_TABS = { care: 'home', backups: 'home', account: 'home' };

/** The tab bar (real tabs for keyboards and screen readers: arrow keys move between them). */
function TabBar( { tab, onSelect, badges } ) {
	const onKey = ( e ) => {
		const i = TABS.findIndex( ( t ) => t.name === tab );
		const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if ( d ) {
			e.preventDefault();
			const next = TABS[ ( i + d + TABS.length ) % TABS.length ].name;
			onSelect( next );
			window.requestAnimationFrame( () => document.getElementById( 'abai-tab-' + next )?.focus() );
		}
	};
	return (
		<div className="abai-tabbar" role="tablist" aria-label={ __( 'Oyen Writer', 'oyen-writer' ) } onKeyDown={ onKey }>
			{ TABS.map( ( t ) => (
				<button
					key={ t.name }
					type="button"
					role="tab"
					id={ 'abai-tab-' + t.name }
					aria-selected={ tab === t.name }
					aria-controls="abai-tabpanel"
					tabIndex={ tab === t.name ? 0 : -1 }
					onClick={ () => onSelect( t.name ) }
				>
					{ t.title }
					{ badges[ t.name ] ? <span className="abai-tabbar__n">{ badges[ t.name ] }</span> : null }
				</button>
			) ) }
		</div>
	);
}

/** Which setup screen (if any) to show for this status. Decided once per page load, then the screens drive it. */
function initialFlow( status ) {
	if ( ! status.connected ) {
		return { kind: 'wizard', step: 0 };
	}
	const writing = status.free_article?.article_id && ! [ 'delivered', 'held', 'failed' ].includes( status.free_article?.status );
	const unfinished = status.settings && status.plan?.id === 'free' && ! status.free_article?.used && ! status.free_article?.article_id;
	if ( status.settings && writing ) {
		return { kind: 'wizard', step: 4 };
	}
	if ( unfinished ) {
		return { kind: 'wizard', step: 3 };
	}
	if ( ! status.settings ) {
		return { kind: 'wizard', step: 1 };
	}
	return null;
}

function App() {
	const { status, error, errorCode, refresh } = useStatus();
	const [ tab, setTab ] = useState( () => {
		const h = ( window.location.hash || '' ).replace( /^#\/?/, '' );
		return TABS.some( ( t ) => t.name === h ) ? h : OLD_TABS[ h ] || 'home';
	} );
	const [ view, setView ] = useState( null ); // a sub-view inside a tab (Articles: queue, published, campaigns, or a campaign id)
	const [ flow, setFlow ] = useState( undefined ); // undefined = not decided yet; null = the tabs
	const [ toast, setToast ] = useState( '' );

	useEffect( () => {
		if ( ! status ) {
			return;
		}
		if ( flow === undefined ) {
			setFlow( initialFlow( status ) );
		}
		if ( ! status.connected && flow?.kind !== 'wizard' ) {
			setFlow( { kind: 'wizard', step: 0 } ); // disconnected (or never connected): back to the start
		}
	}, [ status, flow ] );

	const goTo = ( name, sub = null ) => {
		const n = OLD_TABS[ name ] || name;
		setTab( n );
		// Older links: articles + campaigns/links/a campaign id now live on the Campaigns tab.
		if ( n === 'articles' && sub && ! [ 'queue', 'published' ].includes( sub ) ) {
			return goTo( 'campaigns', sub );
		}
		setView( sub );
		try {
			window.history.replaceState( null, '', '#/' + n );
		} catch ( e ) {
			// ignore
		}
		window.scrollTo( { top: 0 } );
	};

	if ( error && ! status ) {
		return (
			<div className="abai-app">
				<Header />
				<LoadFailed error={ error } code={ errorCode } refresh={ refresh } />
			</div>
		);
	}
	if ( ! status || flow === undefined ) {
		return (
			<div className="abai-app">
				<Header />
				<Loading />
			</div>
		);
	}

	const finish = async ( target, message ) => {
		setFlow( null );
		await refresh();
		goTo( target || 'home' );
		if ( message ) {
			setToast( message );
		}
	};
	let body;
	if ( flow?.kind === 'wizard' ) {
		body = (
			<Wizard
				key={ ( flow.step ?? 'start' ) + ( status.connected ? 'c' : 'n' ) }
				status={ status }
				refresh={ refresh }
				startStep={ status.connected ? Math.max( 1, flow.step || 1 ) : 0 }
				onConnected={ async () => {
					const s = await refresh();
					setFlow( s ? initialFlow( s ) : { kind: 'wizard', step: 1 } );
				} }
				onFinished={ finish }
			/>
		);
	} else {
		const badges = {
			articles: ( status.messages || [] ).some( ( m ) => m.code === 'delivery_pending' ) ? '!' : 0,
		};
		body = (
			<>
				<TabBar tab={ tab } onSelect={ ( t ) => goTo( t ) } badges={ badges } />
				<div id="abai-tabpanel" role="tabpanel" aria-labelledby={ 'abai-tab-' + tab } className="abai-tabpanel">
					{ tab === 'campaigns' && <CampaignsTab key={ String( view ) } status={ status } refresh={ refresh } goTo={ goTo } view={ view } /> }
					{ tab === 'articles' && <ArticlesTab key={ String( view ) } status={ status } refresh={ refresh } goTo={ goTo } view={ view } /> }
					{ tab === 'plans' && <Plans key={ String( view ) } status={ status } refresh={ refresh } goTo={ goTo } view={ view } /> }
					{ tab === 'help' && <Help /> }
					{ tab === 'home' && <Home status={ status } refresh={ refresh } goTo={ goTo } onWriteFree={ () => setFlow( { kind: 'wizard', step: 4 } ) } onArticlesPath={ () => setFlow( { kind: 'wizard', step: 1 } ) } /> }
				</div>
			</>
		);
	}

	return (
		<div className={ 'abai-app' + ( flow ? ' is-flow' : '' ) }>
			<Header status={ status } refresh={ refresh } />
			{ error && (
				<Notice status="warning" isDismissible={ false } className="abai-stale">
					{ __( 'We could not refresh this page just now, so some of it may be out of date.', 'oyen-writer' ) } { error }{ ' ' }
					<Button variant="link" onClick={ () => refresh( true ) }>{ __( 'Try again', 'oyen-writer' ) }</Button>
				</Notice>
			) }
			{ toast && (
				<Notice status="success" onRemove={ () => setToast( '' ) } className="abai-toastline">
					{ toast }
				</Notice>
			) }
			{ body }
		</div>
	);
}

const container = document.getElementById( 'abai-root' );
if ( container ) {
	createRoot( container ).render( <App /> );
}
