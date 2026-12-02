/**
 * Articles tab (Coming next, Published) and Campaigns tab (campaigns, phrase links). Autopilot is switched on both.
 * Each view loads only when it is opened (one request per view).
 */
import { useState } from '@wordpress/element';
import { Button, Notice } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { St, TabHead, formatDate } from './common';
import { PublishedList, Queue } from './Screens';
import Campaigns from './Campaigns';
import Monetize from './Monetize';

const ARTICLE_VIEWS = [
	{ id: 'queue', label: __( 'Coming next', 'oyen-writer' ) },
	{ id: 'published', label: __( 'Published', 'oyen-writer' ) },
];
const CAMPAIGN_VIEWS = [
	{ id: 'campaigns', label: __( 'Campaigns', 'oyen-writer' ) },
	{ id: 'links', label: __( 'Phrase links', 'oyen-writer' ) },
];

/** Autopilot on/off with what comes next, in plain words. */
export function AutopilotLine( { status, refresh, goTo } ) {
	const [ busy, setBusy ] = useState( false );
	const [ err, setErr ] = useState( '' );
	const [ errCode, setErrCode ] = useState( '' );
	const on = !! status.autopilot?.enabled;
	const next = status.next_article;
	const toggle = async () => {
		setBusy( true );
		setErr( '' );
		setErrCode( '' );
		try {
			await api.put( '/autopilot', { enabled: ! on } );
			await refresh();
		} catch ( e ) {
			// The service decides whether autopilot can run for this account (for example, it needs a plan).
			setErr( errorMessage( e ) );
			setErrCode( ( e && e.code ) || '' );
		}
		setBusy( false );
	};
	let st;
	if ( ! on ) {
		st = <St tone="off" label={ __( 'Autopilot:', 'oyen-writer' ) } word={ __( 'Paused', 'oyen-writer' ) } />;
	} else if ( next ) {
		st = <St tone="ok" label={ __( 'Autopilot:', 'oyen-writer' ) } word={ __( 'On', 'oyen-writer' ) } detail={ sprintf( /* translators: %s: date and time */ __( 'next %s', 'oyen-writer' ), formatDate( next.at, status.settings?.timezone ) ) } />;
	} else {
		st = <St tone="warn" label={ __( 'Autopilot:', 'oyen-writer' ) } word={ __( 'On', 'oyen-writer' ) } detail={ __( 'no campaign is active', 'oyen-writer' ) } />;
	}
	return (
		<div className="abai-autoline">
			<div className="abai-autoline__st">
				{ st }
				{ on && status.campaigns?.active > 0 && (
					<span className="abai-muted abai-small">
						{ sprintf( /* translators: %d: active campaigns */ _n( '%d active campaign', '%d active campaigns', status.campaigns.active, 'oyen-writer' ), status.campaigns.active ) }
					</span>
				) }
			</div>
			<Button variant={ on ? 'secondary' : 'primary' } size="compact" onClick={ toggle } isBusy={ busy } disabled={ busy }>
				{ on ? __( 'Pause autopilot', 'oyen-writer' ) : __( 'Turn on autopilot', 'oyen-writer' ) }
			</Button>
			{ err && <p className="abai-inline-error" role="alert">{ err }</p> }
			{ errCode === 'abai_upgrade_required' && <Button variant="link" onClick={ () => goTo( 'plans' ) }>{ __( 'See plans', 'oyen-writer' ) }</Button> }
		</div>
	);
}

/** Pill views inside a tab. */
function Views( { views, current, onPick, counts = {} } ) {
	return (
		<div className="abai-views" role="group" aria-label={ __( 'Show', 'oyen-writer' ) }>
			{ views.map( ( v ) => (
				<button key={ v.id } type="button" className="abai-view" aria-pressed={ current === v.id } onClick={ () => onPick( v.id ) }>
					{ v.label }
					{ counts[ v.id ] ? <span className="abai-view__n">{ counts[ v.id ] }</span> : null }
				</button>
			) ) }
		</div>
	);
}

function Pending( { status } ) {
	return ( status.messages || [] ).filter( ( m ) => m.code === 'delivery_pending' || m.code === 'quota_exhausted' ).map( ( m ) => (
		<Notice key={ m.code } status="warning" isDismissible={ false }>{ m.text }</Notice>
	) );
}

/** Articles tab (0.4.1): Coming next and Published. Campaigns have their own tab. */
export default function ArticlesTab( { status, refresh, goTo, view } ) {
	const [ current, setCurrent ] = useState( view === 'published' ? 'published' : 'queue' );
	const setupNeeded = ! status.settings;
	return (
		<div className="abai-articles">
			<TabHead title={ __( 'Articles', 'oyen-writer' ) } sub={ __( 'What Oyen writes next and what it has published.', 'oyen-writer' ) } watch="articles" />
			<Pending status={ status } />
			{ setupNeeded ? null : <AutopilotLine status={ status } refresh={ refresh } goTo={ goTo } /> }
			<Views views={ ARTICLE_VIEWS } current={ current } onPick={ setCurrent } />
			{ /* Reload the list when autopilot is switched, so Coming next updates without a page reload. */ }
			{ current === 'queue' && <Queue key={ String( !! status.autopilot?.enabled ) + ':' + ( status.next_article?.at || '' ) } status={ status } goTo={ goTo } /> }
			{ current === 'published' && <PublishedList /> }
		</div>
	);
}

/** Campaigns tab (0.4.1): each subject with its topics, style, schedule and money links, plus site-wide phrase links. */
export function CampaignsTab( { status, refresh, goTo, view } ) {
	const isCampaignId = view && ! [ 'campaigns', 'links' ].includes( view );
	const [ current, setCurrent ] = useState( view === 'links' ? 'links' : 'campaigns' );
	const [ openId, setOpenId ] = useState( isCampaignId ? view : null );
	const setupNeeded = ! status.settings;
	return (
		<div className="abai-articles abai-campaigns-tab">
			<TabHead
				title={ __( 'Campaigns', 'oyen-writer' ) }
				sub={ __( 'Each campaign is one subject: its topics, style, schedule and money links.', 'oyen-writer' ) }
				watch={ current === 'links' ? 'monetize' : 'campaigns' }
			/>
			{ setupNeeded ? null : <AutopilotLine status={ status } refresh={ refresh } goTo={ goTo } /> }
			<Views
				views={ CAMPAIGN_VIEWS }
				current={ current }
				counts={ { campaigns: status.campaigns?.n } }
				onPick={ ( id ) => {
					setCurrent( id );
					setOpenId( null );
				} }
			/>
			{ current === 'campaigns' && <Campaigns status={ status } refresh={ refresh } goTo={ goTo } openId={ openId } onOpened={ () => setOpenId( null ) } /> }
			{ current === 'links' && <Monetize siteWide /> }
		</div>
	);
}
