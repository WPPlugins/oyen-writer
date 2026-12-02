import { useEffect, useState } from '@wordpress/element';
import {
	Button,
	CheckboxControl,
	TextControl,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { QualityReport } from './Wizard';
import { ErrorNotice, Loading, STATUS_LABELS, formatDate } from './common';

/* ------------------------------------------------------------------ Articles */

function ArticleRow( { a } ) {
	const [ open, setOpen ] = useState( false );
	const [ report, setReport ] = useState( null );
	const [ err, setErr ] = useState( '' );
	const toggle = async () => {
		const next = ! open;
		setOpen( next );
		if ( next && ! report ) {
			try {
				setReport( ( await api.get( `/articles/${ a.id }` ) ).quality_report || false );
			} catch ( e ) {
				setErr( errorMessage( e ) );
			}
		}
	};
	return (
		<>
			<tr>
				<td>{ a.title || '—' }</td>
				<td>{ STATUS_LABELS[ a.status ] || a.status }</td>
				<td>{ a.quality_score ? Math.round( a.quality_score ) : '—' }</td>
				<td>{ a.seo_score !== null && a.seo_score !== undefined ? Math.round( a.seo_score ) : '—' }</td>
				<td>{ formatDate( a.created_at ) }</td>
				<td>
					{ a.edit_url && <a href={ a.edit_url }>{ __( 'Open in editor', 'oyen-writer' ) }</a> }
					{ a.quality_score && a.has_report !== 0 && a.has_report !== false ? (
						<>
							{ a.edit_url ? ' · ' : '' }
							<Button variant="link" onClick={ toggle } aria-expanded={ open }>
								{ open ? __( 'Hide report', 'oyen-writer' ) : __( 'View report', 'oyen-writer' ) }
							</Button>
						</>
					) : null }
				</td>
			</tr>
			{ open && (
				<tr className="abai-report-row">
					<td colSpan="6">
						{ err && <ErrorNotice message={ err } /> }
						{ ! err && report === null && <Loading /> }
						{ report === false && <p>{ __( 'Reports are kept for 30 days after an article arrives. The article itself is on your site.', 'oyen-writer' ) }</p> }
						{ report && <QualityReport report={ report } /> }
					</td>
				</tr>
			) }
		</>
	);
}

export function ArticleTable( { articles } ) {
	if ( ! articles.length ) {
		return <p>{ __( 'No articles yet.', 'oyen-writer' ) }</p>;
	}
	return (
		<div className="abai-table-wrap">
		<table className="widefat striped abai-table">
			<thead>
				<tr>
					<th>{ __( 'Title', 'oyen-writer' ) }</th>
					<th>{ __( 'Status', 'oyen-writer' ) }</th>
					<th>{ __( 'Quality', 'oyen-writer' ) }</th>
					<th>{ __( 'SEO', 'oyen-writer' ) }</th>
					<th>{ __( 'Created', 'oyen-writer' ) }</th>
					<th><span className="screen-reader-text">{ __( 'Actions', 'oyen-writer' ) }</span></th>
				</tr>
			</thead>
			<tbody>
				{ articles.map( ( a ) => (
					<ArticleRow key={ a.id } a={ a } />
				) ) }
			</tbody>
		</table>
		<p className="abai-table-note">
			{ __( 'Showing your latest 50 articles. Every article stays on your site as a normal post; quality reports are kept for 30 days after it arrives.', 'oyen-writer' ) }
		</p>
		</div>
	);
}

/** What autopilot writes next across the active campaigns, with expected times. */
export function Queue( { status, goTo } ) {
	const [ queue, setQueue ] = useState( null );
	const [ error, setError ] = useState( '' );
	useEffect( () => {
		if ( ! status.autopilot?.enabled ) {
			setQueue( [] ); // nothing scheduled: no need to ask the service
			return;
		}
		api.get( '/queue' ).then( ( r ) => setQueue( r.queue ) ).catch( ( e ) => setError( errorMessage( e ) ) );
	}, [] ); // eslint-disable-line react-hooks/exhaustive-deps
	if ( error ) {
		return <ErrorNotice message={ error } />;
	}
	if ( queue === null ) {
		return <Loading />;
	}
	if ( ! status.autopilot?.enabled || ! queue.length ) {
		// Neutral wording: what the plan includes is the service's answer to "Turn on autopilot" (shown above).
		const on = !! status.autopilot?.enabled;
		return (
			<div className="abai-panel abai-empty">
				<h3>{ on ? __( 'No campaign is active', 'oyen-writer' ) : __( 'Nothing scheduled yet', 'oyen-writer' ) }</h3>
				<p>
					{ on
						? __( 'Turn a campaign on to fill the queue.', 'oyen-writer' )
						: __( 'Turn autopilot on above and new articles are written and posted on the days you choose. They show up here first.', 'oyen-writer' ) }
				</p>
				<Button variant="secondary" onClick={ () => goTo( 'campaigns' ) }>{ __( 'Go to campaigns', 'oyen-writer' ) }</Button>
			</div>
		);
	}
	return (
		<div className="abai-panel is-flush">
			<ol className="abai-queue">
				{ queue.map( ( q, i ) => (
					<li key={ q.campaign_id + q.at } className={ i === 0 ? 'is-first' : '' }>
						<span className="abai-queue__n">{ i + 1 }</span>
						<span className="abai-queue__main">
							<strong>{ q.title || __( 'A fresh topic, planned when it is time', 'oyen-writer' ) }</strong>
							<span className="abai-queue__camp">{ q.campaign_name }</span>
						</span>
						<span className="abai-queue__when">{ formatDate( q.at, status.settings?.timezone ) }</span>
					</li>
				) ) }
			</ol>
			<p className="abai-panel__foot abai-muted abai-small">{ __( 'Change topics, their order or the schedule inside each campaign.', 'oyen-writer' ) }</p>
		</div>
	);
}

/** Published and drafts: the latest 50 articles of this site, newest first, with their report. */
export function PublishedList() {
	const [ articles, setArticles ] = useState( null );
	const [ error, setError ] = useState( '' );
	useEffect( () => {
		api.get( '/articles' ).then( ( r ) => setArticles( r.articles ) ).catch( ( e ) => setError( errorMessage( e ) ) );
	}, [] );
	if ( error ) {
		return <ErrorNotice message={ error } />;
	}
	if ( articles === null ) {
		return <Loading />;
	}
	return (
		<div className="abai-panel is-flush">
			<ArticleTable articles={ articles } />
		</div>
	);
}

/* ------------------------------------------------------------------ Topics */

/** One-click directions for the idea generator: a beginner does not have to know what to type. */
const IDEA_DIRECTIONS = [
	__( 'For complete beginners', 'oyen-writer' ),
	__( 'Common problems and fixes', 'oyen-writer' ),
	__( 'Seasonal and holidays', 'oyen-writer' ),
	__( 'On a budget', 'oyen-writer' ),
	__( 'Comparisons: this or that', 'oyen-writer' ),
	__( 'Myths and mistakes', 'oyen-writer' ),
	__( 'Step-by-step projects', 'oyen-writer' ),
	__( 'Questions people ask', 'oyen-writer' ),
];

/** "Get more ideas": the same planner as setup, pointed in any direction, never repeating what the site already has. */
function IdeaGenerator( { onAdded, q = '' } ) {
	const [ direction, setDirection ] = useState( '' );
	const [ ideas, setIdeas ] = useState( null );
	const [ picked, setPicked ] = useState( [] );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ added, setAdded ] = useState( 0 );

	const generate = async ( dir ) => {
		const d = dir ?? direction;
		setDirection( d );
		setBusy( true );
		setError( '' );
		setAdded( 0 );
		try {
			const r = await api.post( '/topic-ideas' + q, d.trim() ? { angle: d.trim() } : {} );
			setIdeas( r.ideas );
			setPicked( r.ideas.map( ( _, i ) => i ) );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};
	const add = async () => {
		setBusy( true );
		setError( '' );
		try {
			const chosen = picked.map( ( i ) => ideas[ i ] ).map( ( t ) => ( { title: t.title, primary_keyword: t.primary_keyword, article_type: t.article_type } ) );
			await api.post( '/topics/bulk' + q, { topics: chosen } );
			setAdded( chosen.length );
			setIdeas( null );
			await onAdded();
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};

	return (
		<div className="abai-ideagen">
			<p className="abai-ideagen__h">{ __( 'Get more ideas', 'oyen-writer' ) }</p>
			<p className="description">
				{ __( 'There is no end to what your blog can cover. Pick a direction, or type your own, and we suggest fresh topics that are not on your site yet.', 'oyen-writer' ) }
			</p>
			<div className="abai-chips" role="group" aria-label={ __( 'Directions', 'oyen-writer' ) }>
				{ IDEA_DIRECTIONS.map( ( d ) => (
					<Button key={ d } variant={ direction === d ? 'primary' : 'secondary' } size="small" disabled={ busy } onClick={ () => generate( d ) }>
						{ d }
					</Button>
				) ) }
			</div>
			<div className="abai-add-topic">
				<TextControl
					label={ __( 'Or your own direction', 'oyen-writer' ) }
					value={ direction }
					onChange={ setDirection }
					placeholder={ __( 'e.g. sourdough for people with a busy job', 'oyen-writer' ) }
					__nextHasNoMarginBottom
				/>
				<Button variant="primary" isBusy={ busy && ! ideas } disabled={ busy } onClick={ () => generate() }>
					{ __( 'Suggest ideas', 'oyen-writer' ) }
				</Button>
			</div>
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			{ busy && ! ideas && <Loading label={ __( 'Thinking up fresh ideas…', 'oyen-writer' ) } /> }
			{ added > 0 && (
				<p className="abai-inline-ok">
					{ sprintf(
						/* translators: %d: number of topics */
						_n( '%d topic added to your list.', '%d topics added to your list.', added, 'oyen-writer' ),
						added
					) }
				</p>
			) }
			{ ideas && ideas.length > 0 && (
				<>
					<ul className="abai-ideas">
						{ ideas.map( ( t, i ) => (
							<li key={ t.title } className={ picked.includes( i ) ? 'is-picked' : '' }>
								<CheckboxControl
									label={ t.title }
									checked={ picked.includes( i ) }
									onChange={ () => setPicked( ( p ) => ( p.includes( i ) ? p.filter( ( x ) => x !== i ) : [ ...p, i ] ) ) }
									__nextHasNoMarginBottom
								/>
							</li>
						) ) }
					</ul>
					<p className="abai-actions">
						<Button variant="primary" onClick={ add } isBusy={ busy } disabled={ busy || ! picked.length }>
							{ sprintf(
								/* translators: %d: number of ideas */
								_n( 'Add %d idea to my list', 'Add %d ideas to my list', picked.length, 'oyen-writer' ),
								picked.length
							) }
						</Button>{ ' ' }
						<Button variant="tertiary" onClick={ () => generate() } disabled={ busy }>
							{ __( 'Show different ideas', 'oyen-writer' ) }
						</Button>
					</p>
				</>
			) }
		</div>
	);
}

/** One campaign's topic queue (the primary campaign's when no id is given). */
export function TopicsPanel( { campaignId } ) {
	const q = campaignId ? '?campaign=' + encodeURIComponent( campaignId ) : '';
	const [ topics, setTopics ] = useState( null );
	const [ title, setTitle ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const load = () => api.get( '/topics' + q ).then( ( r ) => setTopics( r.topics ) ).catch( ( e ) => setError( errorMessage( e ) ) );
	useEffect( () => {
		load();
	}, [ campaignId ] );

	const run = async ( fn ) => {
		setError( '' );
		try {
			await fn();
			await load();
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
	};
	const move = ( index, delta ) => {
		const ids = topics.map( ( t ) => t.id );
		const j = index + delta;
		if ( j < 0 || j >= ids.length ) {
			return;
		}
		[ ids[ index ], ids[ j ] ] = [ ids[ j ], ids[ index ] ];
		run( () => api.put( '/topics/order', { ids } ) );
	};

	return (
		<div className="abai-topics-panel">
				<p>
					{ __( 'These are the next articles of this campaign, in order. Autopilot writes them from the top. When the list runs low, we plan new topics by ourselves, so it never runs dry. Remove any you do not want, move the ones you do, or add your own.', 'oyen-writer' ) }
				</p>
				<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
				<IdeaGenerator onAdded={ load } q={ q } />
				<div className="abai-add-topic">
					<TextControl label={ __( 'Add your own topic', 'oyen-writer' ) } value={ title } onChange={ setTitle } placeholder={ __( 'e.g. How to clean a moka pot', 'oyen-writer' ) } __nextHasNoMarginBottom />
					<Button variant="secondary" disabled={ title.trim().length < 8 } onClick={ () => run( async () => { await api.post( '/topics' + q, { title } ); setTitle( '' ); } ) }>{ __( 'Add', 'oyen-writer' ) }</Button>
				</div>
				{ topics === null ? <Loading /> : ! topics.length ? (
					<p>{ __( 'Nothing planned yet. Pick a direction above to get ideas, or add your own topic. Autopilot also plans topics by itself.', 'oyen-writer' ) }</p>
				) : (
					<ol className="abai-topics">
						{ topics.map( ( t, i ) => (
							<li key={ t.id }>
								<span>{ t.title }{ t.source === 'member' ? <em> { __( '(yours)', 'oyen-writer' ) }</em> : null }</span>
								<span className="abai-topics__actions">
									<Button size="small" icon="arrow-up-alt2" label={ __( 'Move up', 'oyen-writer' ) } onClick={ () => move( i, -1 ) } disabled={ i === 0 } />
									<Button size="small" icon="arrow-down-alt2" label={ __( 'Move down', 'oyen-writer' ) } onClick={ () => move( i, 1 ) } disabled={ i === topics.length - 1 } />
									<Button size="small" icon="trash" label={ __( 'Remove', 'oyen-writer' ) } isDestructive onClick={ () => run( () => api.del( `/topics/${ t.id }` ) ) } disabled={ t.status !== 'planned' } />
								</span>
							</li>
						) ) }
					</ol>
				) }
		</div>
	);
}
