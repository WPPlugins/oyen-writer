/**
 * Campaigns (0.2.0): each campaign is one subject this site writes about, with its own topics, style, article mix,
 * schedule, categories and money-making links. The list shows them all; the editor has five parts (Subject, Style,
 * Schedule, Monetize, Write now). Everything is saved on the service, so the website shows the same campaigns.
 */
import { useEffect, useMemo, useState } from '@wordpress/element';
import {
	Button,
	Card,
	CardBody,
	CheckboxControl,
	FormTokenField,
	Notice,
	RangeControl,
	SelectControl,
	TabPanel,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { DAYS, DEFAULT_SETTINGS, TONES } from './Wizard';
import { TopicsPanel } from './Screens';
import { ErrorNotice, Loading, WatchHow, formatDate } from './common';

const ICONS = { how_to: '🛠', beginners_guide: '🌱', pillar_guide: '🏛', listicle: '🔢', comparison: '⚖', explainer: '💡', faq: '❓', problem_solution: '🩹', tips_roundup: '✨', buyers_checklist: '🛒', seasonal: '🍂' };

const STATUS = {
	active: { label: __( 'Active', 'oyen-writer' ), cls: 'is-active' },
	paused: { label: __( 'Paused', 'oyen-writer' ), cls: 'is-paused' },
	draft: { label: __( 'Draft', 'oyen-writer' ), cls: 'is-draft' },
};

const AMAZON_DOMAINS = [ 'amazon.com', 'amazon.co.uk', 'amazon.ca', 'amazon.com.au', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.nl', 'amazon.se', 'amazon.pl', 'amazon.com.be', 'amazon.in', 'amazon.co.jp', 'amazon.sg', 'amazon.ae', 'amazon.sa', 'amazon.com.tr', 'amazon.com.br', 'amazon.com.mx', 'amazon.eg' ];

const DEFAULT_MONETIZE = {
	amazon_tag: '',
	amazon_domain: 'amazon.com',
	products: [],
	max_links: 3,
	needs_list: true,
	disclosure_enabled: true,
	disclosure_text: __( 'This article contains affiliate links. If you buy through them, we may earn a commission at no extra cost to you.', 'oyen-writer' ),
	adsense_client: '',
	ad_slots: [],
};

const PLACEMENTS = [
	{ value: 'after_intro', label: __( 'After the first paragraph', 'oyen-writer' ) },
	{ value: 'middle', label: __( 'In the middle of the article', 'oyen-writer' ) },
	{ value: 'after_paragraph', label: __( 'After a paragraph I choose', 'oyen-writer' ) },
	{ value: 'end', label: __( 'At the end of the article', 'oyen-writer' ) },
];

/** A new campaign: copies the main campaign's style and starts on "Save as drafts" (the owner can change it). */
function blank( base ) {
	return {
		name: '',
		settings: { ...DEFAULT_SETTINGS, ...( base || {} ), niche: '', audience: '', keywords: [], brand_voice: '', publish_mode: 'draft' },
		template_mix: [],
		categories: [],
		monetize: { ...DEFAULT_MONETIZE },
	};
}

function daysLabel( s ) {
	const names = DAYS.filter( ( [ d ] ) => ( s.publish_days || [] ).includes( d ) ).map( ( [ , l ] ) => l.slice( 0, 3 ) );
	return names.length === 7 ? __( 'Every day', 'oyen-writer' ) : names.join( ', ' );
}

/* ------------------------------------------------------------------ list */

function CampaignCard( { c, onOpen, onStatus, busy } ) {
	const st = STATUS[ c.status ];
	const money = c.monetize || {};
	const earns = [ money.amazon_tag && 'Amazon', ( money.products || [] ).length && __( 'Your links', 'oyen-writer' ), money.adsense_client && 'AdSense' ].filter( Boolean );
	return (
		<Card className={ 'abai-camp ' + st.cls }>
			<CardBody>
				<div className="abai-camp__top">
					<span className={ 'abai-camp__status ' + st.cls }>{ st.label }</span>
					{ c.primary && <span className="abai-pill abai-pill--soft">{ __( 'Main campaign', 'oyen-writer' ) }</span> }
				</div>
				<h3 className="abai-camp__name">{ c.name }</h3>
				<p className="abai-camp__about">{ c.settings?.niche || __( 'Not finished yet: say what it is about.', 'oyen-writer' ) }</p>
				<ul className="abai-camp__facts">
					<li>
						<span>{ __( 'Schedule', 'oyen-writer' ) }</span>
						{ daysLabel( c.settings || {} ) } · { c.settings?.publish_time_local }
					</li>
					<li>
						<span>{ __( 'Next', 'oyen-writer' ) }</span>
						{ c.status === 'active' && c.next_run_at ? formatDate( c.next_run_at, c.settings?.timezone ) : '—' }
					</li>
					<li>
						<span>{ __( 'Articles', 'oyen-writer' ) }</span>
						{ sprintf( /* translators: 1: this period, 2: total */ __( '%1$d this month · %2$d total', 'oyen-writer' ), c.articles_period, c.articles_total ) }
					</li>
					<li>
						<span>{ __( 'Earns with', 'oyen-writer' ) }</span>
						{ earns.length ? earns.join( ' · ' ) : __( 'Not set up', 'oyen-writer' ) }
					</li>
				</ul>
				{ c.next_topic && c.status === 'active' && (
					<p className="abai-camp__next">
						<span>{ __( 'Up next', 'oyen-writer' ) }</span> { c.next_topic }
					</p>
				) }
				<div className="abai-camp__actions">
					<Button variant="primary" onClick={ () => onOpen( c.id ) }>{ __( 'Open', 'oyen-writer' ) }</Button>
					{ c.status === 'active' ? (
						<Button variant="secondary" onClick={ () => onStatus( c.id, 'paused' ) } disabled={ busy }>{ __( 'Pause', 'oyen-writer' ) }</Button>
					) : (
						<Button variant="secondary" onClick={ () => onStatus( c.id, 'active' ) } disabled={ busy || ! c.ready }>
							{ __( 'Turn on', 'oyen-writer' ) }
						</Button>
					) }
				</div>
			</CardBody>
		</Card>
	);
}

function CampaignList( { data, onOpen, onNew, onStatus, busy, goTo } ) {
	const { campaigns, limits } = data;
	const activeText =
		limits.active === null
			? sprintf( /* translators: %d: active campaigns */ _n( '%d active campaign', '%d active campaigns', limits.active_used, 'oyen-writer' ), limits.active_used )
			: sprintf( /* translators: 1: active, 2: allowed */ __( '%1$d of %2$d active campaigns', 'oyen-writer' ), limits.active_used, limits.active );
	return (
		<div className="abai-camps">
			<div className="abai-camps__head">
				<div>
					<h2 className="abai-h">{ __( 'Campaigns', 'oyen-writer' ) }</h2>
					<p className="description">
						{ __( 'A campaign is one subject your site writes about, with its own topics, style, schedule and money links. Run several on one site: “Camera reviews” with Amazon links, “Photo tips” with AdSense.', 'oyen-writer' ) }
					</p>
				</div>
				<Button variant="primary" onClick={ onNew }>{ __( '+ New campaign', 'oyen-writer' ) }</Button>
			</div>
			<p className="abai-camps__limit">
				<strong>{ activeText }</strong> · { __( 'All campaigns share your plan’s monthly articles.', 'oyen-writer' ) }
				{ limits.active !== null && limits.active_used >= limits.active && (
					<>
						{ ' ' }
						<Button variant="link" onClick={ () => goTo( 'plans' ) }>{ __( 'Run more at once', 'oyen-writer' ) }</Button>
					</>
				) }
			</p>
			{ ! data.autopilot && campaigns.some( ( c ) => c.status === 'active' ) && (
				<Notice status="warning" isDismissible={ false }>
					{ __( 'Autopilot is paused, so no campaign writes on its schedule. Turn it on above.', 'oyen-writer' ) }
				</Notice>
			) }
			<div className="abai-camps__grid">
				{ campaigns.map( ( c ) => (
					<CampaignCard key={ c.id } c={ c } onOpen={ onOpen } onStatus={ onStatus } busy={ busy } />
				) ) }
				<button type="button" className="abai-camp abai-camp--new" onClick={ onNew }>
					<span aria-hidden="true">＋</span>
					<strong>{ __( 'New campaign', 'oyen-writer' ) }</strong>
					<span className="description">{ __( 'Another subject, another income stream.', 'oyen-writer' ) }</span>
				</button>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ editor parts */

function SubjectPart( { c, set, setS, campaignId } ) {
	const s = c.settings;
	return (
		<div className="abai-settings">
			<TextControl label={ __( 'Campaign name', 'oyen-writer' ) } help={ __( 'Only you see this. For example “Camera reviews”.', 'oyen-writer' ) } value={ c.name } onChange={ ( v ) => set( { name: v } ) } __nextHasNoMarginBottom />
			<TextareaControl label={ __( 'What is it about?', 'oyen-writer' ) } help={ __( 'A sentence or two. Specific works best: “Mirrorless cameras for beginners and hobbyists”.', 'oyen-writer' ) } value={ s.niche } onChange={ ( v ) => setS( { niche: v } ) } rows={ 2 } __nextHasNoMarginBottom />
			<TextControl label={ __( 'Who reads it?', 'oyen-writer' ) } value={ s.audience } onChange={ ( v ) => setS( { audience: v } ) } placeholder={ __( 'e.g. people buying their first camera', 'oyen-writer' ) } __nextHasNoMarginBottom />
			<SelectControl label={ __( 'Topics come from', 'oyen-writer' ) } value={ s.topic_source } options={ [ { value: 'niche', label: __( 'Planned from the subject', 'oyen-writer' ) }, { value: 'keywords', label: __( 'My keywords', 'oyen-writer' ) } ] } onChange={ ( v ) => setS( { topic_source: v } ) } __nextHasNoMarginBottom />
			{ s.topic_source === 'keywords' && (
				<TextareaControl label={ __( 'Keywords to target (one per line)', 'oyen-writer' ) } value={ ( s.keywords || [] ).join( '\n' ) } onChange={ ( v ) => setS( { keywords: v.split( '\n' ).map( ( x ) => x.trim() ).filter( Boolean ).slice( 0, 200 ) } ) } rows={ 5 } __nextHasNoMarginBottom />
			) }
			{ campaignId ? (
				<>
					<h2 className="abai-h">{ __( 'Topic queue', 'oyen-writer' ) }</h2>
					<TopicsPanel campaignId={ campaignId } />
				</>
			) : (
				<p className="description">{ __( 'Save the campaign to plan its topics and add your own.', 'oyen-writer' ) }</p>
			) }
		</div>
	);
}

function MixEditor( { templates, mix, onChange } ) {
	const weight = ( id ) => mix.find( ( m ) => m.template_id === id )?.weight || 0;
	const setWeight = ( id, w ) => {
		const rest = mix.filter( ( m ) => m.template_id !== id );
		onChange( w > 0 ? [ ...rest, { template_id: id, weight: w } ] : rest );
	};
	const total = mix.reduce( ( n, m ) => n + m.weight, 0 );
	return (
		<div className="abai-mix">
			<p className="description">
				{ __( 'Choose the kinds of articles this campaign writes and how often. Leave everything at 0 and we mix how-tos and guides for you.', 'oyen-writer' ) }
			</p>
			<div className="abai-mix__grid">
				{ templates.map( ( t ) => {
					const w = weight( t.id );
					return (
						<div key={ t.id } className={ 'abai-mix__item' + ( w ? ' is-on' : '' ) }>
							<div className="abai-mix__label">
								<span aria-hidden="true">{ ICONS[ t.id ] || '📝' }</span>
								<strong>{ t.name }</strong>
								<span className="abai-mix__pct">{ total && w ? Math.round( ( w / total ) * 100 ) + '%' : '' }</span>
							</div>
							<RangeControl label={ t.name } hideLabelFromVision value={ w } onChange={ ( v ) => setWeight( t.id, v || 0 ) } min={ 0 } max={ 10 } withInputField={ false } __nextHasNoMarginBottom />
						</div>
					);
				} ) }
			</div>
		</div>
	);
}

function StylePart( { c, set, setS, templates } ) {
	const s = c.settings;
	return (
		<div className="abai-settings">
			<div className="abai-two">
				<div>
					<SelectControl label={ __( 'Tone', 'oyen-writer' ) } value={ s.tone } options={ TONES } onChange={ ( v ) => setS( { tone: v } ) } __nextHasNoMarginBottom />
					<SelectControl
						label={ __( 'Length', 'oyen-writer' ) }
						value={ s.article_length }
						options={ [
							{ value: 'short', label: __( 'Short (about 800 words)', 'oyen-writer' ) },
							{ value: 'medium', label: __( 'Medium (about 1,500 words)', 'oyen-writer' ) },
							{ value: 'long', label: __( 'Long (about 2,500 words)', 'oyen-writer' ) },
						] }
						onChange={ ( v ) => setS( { article_length: v } ) }
						__nextHasNoMarginBottom
					/>
				</div>
				<div>
					<ToggleControl label={ __( 'Add images', 'oyen-writer' ) } checked={ s.images_enabled } onChange={ ( v ) => setS( { images_enabled: v } ) } __nextHasNoMarginBottom />
					{ s.images_enabled && (
						<>
							<SelectControl label={ __( 'Images per article', 'oyen-writer' ) } value={ String( s.images_per_article ) } options={ [ 1, 2, 3, 4, 5, 6 ].map( ( n ) => ( { value: String( n ), label: String( n ) } ) ) } onChange={ ( v ) => setS( { images_per_article: Number( v ) } ) } __nextHasNoMarginBottom />
							<SelectControl
								label={ __( 'Image look', 'oyen-writer' ) }
								value={ s.image_style }
								options={ [
									{ value: 'auto', label: __( 'Automatic: a look to suit each article', 'oyen-writer' ) },
									{ value: 'photo', label: __( 'Photos only', 'oyen-writer' ) },
									{ value: 'illustration', label: __( 'Illustrations only', 'oyen-writer' ) },
									{ value: 'flat_vector', label: __( 'Flat vector graphics only', 'oyen-writer' ) },
									{ value: 'watercolor', label: __( 'Watercolor only', 'oyen-writer' ) },
									{ value: 'minimal_3d', label: __( 'Minimal 3D only', 'oyen-writer' ) },
								] }
								onChange={ ( v ) => setS( { image_style: v } ) }
								__nextHasNoMarginBottom
							/>
						</>
					) }
				</div>
			</div>
			<h2 className="abai-h">{ __( 'Article mix', 'oyen-writer' ) }</h2>
			{ templates ? <MixEditor templates={ templates } mix={ c.template_mix } onChange={ ( m ) => set( { template_mix: m } ) } /> : <Loading /> }
			<details className="abai-advanced">
				<summary>{ __( 'Extras and brand voice', 'oyen-writer' ) }</summary>
				<ToggleControl label={ __( 'Link to my existing posts', 'oyen-writer' ) } checked={ s.internal_links_enabled } onChange={ ( v ) => setS( { internal_links_enabled: v } ) } __nextHasNoMarginBottom />
				<ToggleControl label={ __( 'Add an FAQ section', 'oyen-writer' ) } checked={ s.faq_enabled } onChange={ ( v ) => setS( { faq_enabled: v } ) } __nextHasNoMarginBottom />
				<ToggleControl label={ __( 'Add a table of contents', 'oyen-writer' ) } checked={ s.toc_enabled } onChange={ ( v ) => setS( { toc_enabled: v } ) } __nextHasNoMarginBottom />
				<ToggleControl label={ __( 'Add schema markup (JSON-LD)', 'oyen-writer' ) } checked={ s.schema_enabled } onChange={ ( v ) => setS( { schema_enabled: v } ) } __nextHasNoMarginBottom />
				<TextareaControl label={ __( 'Brand voice', 'oyen-writer' ) } help={ __( 'Describe the voice, or paste one to three short samples of your own writing.', 'oyen-writer' ) } value={ s.brand_voice } onChange={ ( v ) => setS( { brand_voice: v } ) } rows={ 5 } __nextHasNoMarginBottom />
			</details>
		</div>
	);
}

function SchedulePart( { c, set, setS, profile, siteCategories } ) {
	const s = c.settings;
	const toggleDay = ( d ) => {
		const next = s.publish_days.includes( d ) ? s.publish_days.filter( ( x ) => x !== d ) : [ ...s.publish_days, d ];
		if ( next.length ) {
			setS( { publish_days: next, posts_per_week: next.length } );
		}
	};
	const isNew = ( name ) => ! ( siteCategories || [] ).some( ( x ) => x.toLowerCase() === name.toLowerCase() );
	return (
		<div className="abai-settings">
			<fieldset className="abai-fieldset abai-days">
				<legend>{ __( 'Days', 'oyen-writer' ) }</legend>
				{ DAYS.map( ( [ d, label ] ) => (
					<CheckboxControl key={ d } label={ label } checked={ s.publish_days.includes( d ) } onChange={ () => toggleDay( d ) } __nextHasNoMarginBottom />
				) ) }
			</fieldset>
			<div className="abai-two">
				<TextControl label={ __( 'Time', 'oyen-writer' ) } type="time" value={ s.publish_time_local } onChange={ ( v ) => setS( { publish_time_local: v } ) } help={ sprintf( /* translators: %s: timezone */ __( 'Timezone: %s', 'oyen-writer' ), s.timezone ) } __nextHasNoMarginBottom />
				<SelectControl label={ __( 'New articles are', 'oyen-writer' ) } value={ s.publish_mode } options={ [ { value: 'draft', label: __( 'Saved as drafts for me to review', 'oyen-writer' ) }, { value: 'publish', label: __( 'Published automatically', 'oyen-writer' ) } ] } onChange={ ( v ) => setS( { publish_mode: v } ) } __nextHasNoMarginBottom />
			</div>
			<FormTokenField
				label={ __( 'WordPress categories', 'oyen-writer' ) }
				value={ c.categories }
				suggestions={ siteCategories || [] }
				onChange={ ( v ) => set( { categories: v.map( ( x ) => ( typeof x === 'string' ? x : x.value ) ).map( ( x ) => x.trim() ).filter( Boolean ).slice( 0, 10 ) } ) }
				__experimentalExpandOnFocus
				__nextHasNoMarginBottom
			/>
			<p className="description">
				{ c.categories.some( isNew )
					? __( 'New category names are created on your site when the first article in them is published.', 'oyen-writer' )
					: __( 'Pick existing categories or type new ones. Leave empty and each article picks the best fit.', 'oyen-writer' ) }
			</p>
			<SelectControl label={ __( 'Author', 'oyen-writer' ) } value={ String( s.default_author || '' ) } options={ [ { value: '', label: __( 'Site default', 'oyen-writer' ) }, ...( profile.authors || [] ).map( ( a ) => ( { value: String( a.id ), label: a.name } ) ) ] } onChange={ ( v ) => setS( { default_author: v ? Number( v ) : null } ) } __nextHasNoMarginBottom />
		</div>
	);
}

function MonetizePart( { c, set } ) {
	const m = c.monetize;
	const setM = ( p ) => set( { monetize: { ...m, ...p } } );
	const setProduct = ( i, p ) => setM( { products: m.products.map( ( r, n ) => ( n === i ? { ...r, ...p } : r ) ) } );
	const setSlot = ( i, p ) => setM( { ad_slots: m.ad_slots.map( ( r, n ) => ( n === i ? { ...r, ...p } : r ) ) } );
	const affiliate = !! m.amazon_tag || m.products.length > 0;
	return (
		<div className="abai-settings abai-money">
			<WatchHow place="monetize" />
			<div className="abai-money__intro">
				<strong>{ __( 'Turn articles into income.', 'oyen-writer' ) }</strong>{ ' ' }
				{ __( 'Everything here is optional. Nothing is added to an article until you fill it in.', 'oyen-writer' ) }
			</div>

			<section className="abai-money__box">
				<h2 className="abai-h">🛒 { __( 'Amazon affiliate links', 'oyen-writer' ) }</h2>
				<p className="description">
					{ __( 'Paste your Amazon tracking ID and you are done. When an article naturally mentions a product, it becomes a link to Amazon with your ID, so you earn a commission on what readers buy. No API keys, nothing else to set up.', 'oyen-writer' ) }
				</p>
				<div className="abai-two">
					<TextControl label={ __( 'Your tracking ID', 'oyen-writer' ) } placeholder="yourname-20" value={ m.amazon_tag } onChange={ ( v ) => setM( { amazon_tag: v.trim() } ) } help={ __( 'Find it in Amazon Associates, top right (it usually ends in -20 or -21).', 'oyen-writer' ) } __nextHasNoMarginBottom />
					<SelectControl label={ __( 'Amazon store', 'oyen-writer' ) } value={ m.amazon_domain } options={ AMAZON_DOMAINS.map( ( d ) => ( { value: d, label: d } ) ) } onChange={ ( v ) => setM( { amazon_domain: v } ) } __nextHasNoMarginBottom />
				</div>
			</section>

			<section className="abai-money__box">
				<h2 className="abai-h">⭐ { __( 'Products and offers you recommend', 'oyen-writer' ) }</h2>
				<p className="description">
					{ __( 'Add specific products with your own link: an Amazon product (from the Associates toolbar), a ClickBank offer, anything. The writer recommends them in articles where they genuinely fit, before anything else.', 'oyen-writer' ) }
				</p>
				{ m.products.map( ( p, i ) => (
					<div className="abai-row abai-row--product" key={ i }>
						<TextControl label={ i === 0 ? __( 'Product', 'oyen-writer' ) : undefined } value={ p.name } onChange={ ( v ) => setProduct( i, { name: v } ) } placeholder={ __( 'e.g. Sony Alpha a6400', 'oyen-writer' ) } __nextHasNoMarginBottom />
						<TextControl label={ i === 0 ? __( 'Your link', 'oyen-writer' ) : undefined } type="url" value={ p.url } onChange={ ( v ) => setProduct( i, { url: v } ) } placeholder="https://amzn.to/…" __nextHasNoMarginBottom />
						<TextControl label={ i === 0 ? __( 'Why it is good (optional)', 'oyen-writer' ) : undefined } value={ p.note } onChange={ ( v ) => setProduct( i, { note: v } ) } placeholder={ __( 'e.g. small, great autofocus', 'oyen-writer' ) } __nextHasNoMarginBottom />
						<Button variant="tertiary" isDestructive onClick={ () => setM( { products: m.products.filter( ( _, n ) => n !== i ) } ) }>{ __( 'Remove', 'oyen-writer' ) }</Button>
					</div>
				) ) }
				{ m.products.length < 30 && (
					<Button variant="secondary" onClick={ () => setM( { products: [ ...m.products, { name: '', url: '', note: '' } ] } ) }>{ __( 'Add a product', 'oyen-writer' ) }</Button>
				) }
			</section>

			{ affiliate && (
				<section className="abai-money__box">
					<h2 className="abai-h">{ __( 'How links appear', 'oyen-writer' ) }</h2>
					<RangeControl label={ __( 'Most product links in one article', 'oyen-writer' ) } value={ m.max_links } onChange={ ( v ) => setM( { max_links: v || 1 } ) } min={ 1 } max={ 10 } help={ __( 'Only where they fit naturally. Three reads like a genuine recommendation.', 'oyen-writer' ) } __nextHasNoMarginBottom />
					<ToggleControl label={ __( 'Add a “What you’ll need” list to how-to and buying articles', 'oyen-writer' ) } checked={ m.needs_list } onChange={ ( v ) => setM( { needs_list: v } ) } __nextHasNoMarginBottom />
					<ToggleControl label={ __( 'Add a disclosure line to articles with affiliate links', 'oyen-writer' ) } help={ __( 'Amazon and most countries require it. Recommended.', 'oyen-writer' ) } checked={ m.disclosure_enabled } onChange={ ( v ) => setM( { disclosure_enabled: v } ) } __nextHasNoMarginBottom />
					{ m.disclosure_enabled && <TextControl label={ __( 'Disclosure text', 'oyen-writer' ) } value={ m.disclosure_text } onChange={ ( v ) => setM( { disclosure_text: v } ) } __nextHasNoMarginBottom /> }
					<p className="abai-honest">✓ { __( 'Never invented prices, star ratings or “I tested it” claims. Links are marked as sponsored, the way Google and Amazon want.', 'oyen-writer' ) }</p>
				</section>
			) }

			<section className="abai-money__box">
				<h2 className="abai-h">📰 { __( 'Google AdSense', 'oyen-writer' ) }</h2>
				<p className="description">
					{ __( 'Show ads in this campaign’s articles. Enter your AdSense publisher ID and the ad unit IDs, no code needed. This plugin does not accept ad code from other networks: use the ad network’s own WordPress plugin.', 'oyen-writer' ) }
				</p>
				<TextControl label={ __( 'Publisher ID', 'oyen-writer' ) } placeholder="ca-pub-1234567890123456" value={ m.adsense_client } onChange={ ( v ) => setM( { adsense_client: v.trim() } ) } __nextHasNoMarginBottom />
				{ m.ad_slots.map( ( slot, i ) => (
					<div className="abai-row abai-row--slot" key={ i }>
						<TextControl label={ i === 0 ? __( 'Ad unit ID', 'oyen-writer' ) : undefined } value={ slot.slot_id } onChange={ ( v ) => setSlot( i, { slot_id: v.replace( /\D/g, '' ) } ) } placeholder="1234567890" __nextHasNoMarginBottom />
						<SelectControl label={ i === 0 ? __( 'Where', 'oyen-writer' ) : undefined } value={ slot.placement } options={ PLACEMENTS } onChange={ ( v ) => setSlot( i, { placement: v } ) } __nextHasNoMarginBottom />
						{ slot.placement === 'after_paragraph' ? (
							<TextControl label={ i === 0 ? __( 'Paragraph', 'oyen-writer' ) : undefined } type="number" min={ 1 } max={ 40 } value={ slot.paragraph } onChange={ ( v ) => setSlot( i, { paragraph: Number( v ) || 1 } ) } __nextHasNoMarginBottom />
						) : (
							<span />
						) }
						<Button variant="tertiary" isDestructive onClick={ () => setM( { ad_slots: m.ad_slots.filter( ( _, n ) => n !== i ) } ) }>{ __( 'Remove', 'oyen-writer' ) }</Button>
					</div>
				) ) }
				{ m.ad_slots.length < 5 && (
					<Button variant="secondary" onClick={ () => setM( { ad_slots: [ ...m.ad_slots, { slot_id: '', placement: m.ad_slots.length ? 'end' : 'middle', paragraph: 3 } ] } ) }>{ __( 'Add an ad unit', 'oyen-writer' ) }</Button>
				) }
			</section>
		</div>
	);
}

function WritePart( { c, campaignId, templates, goTo } ) {
	const [ errorCode, setErrorCode ] = useState( '' );
	const [ mode, setMode ] = useState( 'next' );
	const [ template, setTemplate ] = useState( '' );
	const [ title, setTitle ] = useState( '' );
	const [ keyword, setKeyword ] = useState( '' );
	const [ notes, setNotes ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ started, setStarted ] = useState( false );
	if ( ! campaignId ) {
		return <p className="description">{ __( 'Save the campaign first, then you can write an article right away.', 'oyen-writer' ) }</p>;
	}
	const write = async () => {
		setBusy( true );
		setError( '' );
		setErrorCode( '' );
		try {
			const body = mode === 'next' ? {} : { title, ...( template ? { template_id: template } : {} ), ...( keyword.trim() ? { keyword } : {} ), ...( notes.trim() ? { notes } : {} ) };
			await api.post( `/campaigns/${ campaignId }/write`, body );
			setStarted( true );
		} catch ( e ) {
			setError( errorMessage( e ) );
			setErrorCode( ( e && e.code ) || '' );
		}
		setBusy( false );
	};
	if ( started ) {
		return (
			<div className="abai-started">
				<h2 className="abai-h">{ __( 'Your article is on its way', 'oyen-writer' ) }</h2>
				<p>{ __( 'It usually takes one to three minutes and arrives in Articles with its quality and SEO report. It counts as one of your plan’s articles.', 'oyen-writer' ) }</p>
				<Button variant="primary" onClick={ () => goTo( 'articles' ) }>{ __( 'Go to my articles', 'oyen-writer' ) }</Button>{ ' ' }
				<Button variant="tertiary" onClick={ () => setStarted( false ) }>{ __( 'Write another', 'oyen-writer' ) }</Button>
			</div>
		);
	}
	return (
		<div className="abai-settings abai-composer">
			{ /* The service decides whether this account can write an article now; its answer is shown as it comes. */ }
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			{ errorCode === 'abai_upgrade_required' && (
				<p>
					<Button variant="secondary" onClick={ () => goTo( 'plans' ) }>{ __( 'See plans', 'oyen-writer' ) }</Button>
				</p>
			) }
			<div className="abai-mode" role="radiogroup" aria-label={ __( 'What to write', 'oyen-writer' ) }>
				<label className={ 'abai-mode__opt' + ( mode === 'next' ? ' is-selected' : '' ) }>
					<input type="radio" checked={ mode === 'next' } onChange={ () => setMode( 'next' ) } />
					<span><strong>{ __( 'The next topic in the queue', 'oyen-writer' ) }</strong>{ __( 'Write it now instead of on schedule.', 'oyen-writer' ) }</span>
				</label>
				<label className={ 'abai-mode__opt' + ( mode === 'own' ? ' is-selected' : '' ) }>
					<input type="radio" checked={ mode === 'own' } onChange={ () => setMode( 'own' ) } />
					<span><strong>{ __( 'A topic I choose', 'oyen-writer' ) }</strong>{ __( 'Pick the format and say what it is about.', 'oyen-writer' ) }</span>
				</label>
			</div>
			{ mode === 'own' && (
				<>
					<SelectControl label={ __( 'Format', 'oyen-writer' ) } value={ template } options={ [ { value: '', label: __( 'Let the campaign mix choose', 'oyen-writer' ) }, ...( templates || [] ).map( ( t ) => ( { value: t.id, label: ( ICONS[ t.id ] || '📝' ) + ' ' + t.name } ) ) ] } onChange={ setTemplate } __nextHasNoMarginBottom />
					<TextControl label={ __( 'What should it be about?', 'oyen-writer' ) } value={ title } onChange={ setTitle } placeholder={ ( templates || [] ).find( ( t ) => t.id === template )?.example || __( 'e.g. Sony a6400 vs Fujifilm X-T30 for beginners', 'oyen-writer' ) } __nextHasNoMarginBottom />
					<TextControl label={ __( 'Main keyword (optional)', 'oyen-writer' ) } value={ keyword } onChange={ setKeyword } __nextHasNoMarginBottom />
					<TextareaControl label={ __( 'Anything we should know? (optional)', 'oyen-writer' ) } value={ notes } onChange={ ( v ) => setNotes( v.slice( 0, 600 ) ) } rows={ 3 } __nextHasNoMarginBottom />
				</>
			) }
			<div className="abai-composer__go">
				<Button variant="primary" onClick={ write } isBusy={ busy } disabled={ busy || ! c.settings.niche || ( mode === 'own' && title.trim().length < 8 ) }>
					{ __( 'Write it now', 'oyen-writer' ) }
				</Button>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ editor */

function CampaignEditor( { initial, campaignId, status, templates, siteCategories, onBack, onSaved, goTo } ) {
	const [ c, setC ] = useState( initial );
	const [ dirty, setDirty ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ saved, setSaved ] = useState( '' );
	const [ confirmDelete, setConfirmDelete ] = useState( false );
	const set = ( p ) => {
		setDirty( true );
		setSaved( '' );
		setC( ( prev ) => ( { ...prev, ...p } ) );
	};
	const setS = ( p ) => set( { settings: { ...c.settings, ...p } } );
	const ready = c.name.trim().length >= 2 && c.settings.niche.trim().length >= 2;

	const payload = () => ( {
		name: c.name.trim(),
		settings: { ...c.settings, niche: c.settings.niche.trim() },
		template_mix: c.template_mix,
		categories: c.categories,
		monetize: {
			...c.monetize,
			products: c.monetize.products.filter( ( p ) => p.name.trim() && p.url.trim() ),
			ad_slots: c.monetize.ad_slots.filter( ( s ) => s.slot_id ),
		},
	} );

	const save = async ( extra = {} ) => {
		setBusy( true );
		setError( '' );
		try {
			const r = campaignId ? await api.put( `/campaigns/${ campaignId }`, { ...payload(), ...extra } ) : await api.post( '/campaigns', { ...payload(), ...extra } );
			setDirty( false );
			setSaved( __( 'Saved', 'oyen-writer' ) );
			await onSaved( r.campaign );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};
	const act = async ( fn ) => {
		setBusy( true );
		setError( '' );
		try {
			await fn();
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};
	const st = c.status || 'draft';

	return (
		<div className="abai-editor">
			<div className="abai-editor__head">
				<Button variant="link" onClick={ onBack }>{ __( '← All campaigns', 'oyen-writer' ) }</Button>
				<div className="abai-editor__title">
					<h2>{ c.name || __( 'New campaign', 'oyen-writer' ) }</h2>
					<span className={ 'abai-camp__status ' + STATUS[ st ].cls }>{ STATUS[ st ].label }</span>
				</div>
				<div className="abai-editor__bar">
					{ campaignId && st !== 'active' && (
						<Button
							variant="secondary"
							disabled={ busy || dirty || ! ready }
							onClick={ () => act( async () => onSaved( ( await api.put( `/campaigns/${ campaignId }/status`, { status: 'active' } ) ).campaign, true ) ) }
						>
							{ __( 'Turn on', 'oyen-writer' ) }
						</Button>
					) }
					{ campaignId && st === 'active' && (
						<Button variant="secondary" disabled={ busy } onClick={ () => act( async () => onSaved( ( await api.put( `/campaigns/${ campaignId }/status`, { status: 'paused' } ) ).campaign, true ) ) }>
							{ __( 'Pause', 'oyen-writer' ) }
						</Button>
					) }
					<Button variant="primary" onClick={ () => save() } isBusy={ busy } disabled={ busy || ! ready || ( campaignId && ! dirty ) }>
						{ campaignId ? __( 'Save changes', 'oyen-writer' ) : __( 'Save as draft', 'oyen-writer' ) }
					</Button>
					{ ! campaignId && (
						<Button variant="secondary" onClick={ () => save( { status: 'active' } ) } disabled={ busy || ! ready }>
							{ __( 'Save and turn on', 'oyen-writer' ) }
						</Button>
					) }
					{ saved && <span className="abai-inline-ok">{ saved }</span> }
				</div>
			</div>
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			{ ! ready && <p className="description">{ __( 'Give the campaign a name and say what it is about to save it.', 'oyen-writer' ) }</p> }
			<Card>
				<CardBody>
					<TabPanel
						className="abai-subtabs"
						tabs={ [
							{ name: 'subject', title: __( '1. Subject', 'oyen-writer' ) },
							{ name: 'style', title: __( '2. Style', 'oyen-writer' ) },
							{ name: 'schedule', title: __( '3. Schedule', 'oyen-writer' ) },
							{ name: 'monetize', title: __( '4. Monetize', 'oyen-writer' ) },
							{ name: 'write', title: __( '5. Write now', 'oyen-writer' ) },
						] }
					>
						{ ( t ) => {
							switch ( t.name ) {
								case 'style':
									return <StylePart c={ c } set={ set } setS={ setS } templates={ templates } />;
								case 'schedule':
									return <SchedulePart c={ c } set={ set } setS={ setS } profile={ status.profile } siteCategories={ siteCategories } />;
								case 'monetize':
									return <MonetizePart c={ c } set={ set } />;
								case 'write':
									return <WritePart c={ c } campaignId={ campaignId } templates={ templates } goTo={ goTo } />;
								default:
									return <SubjectPart c={ c } set={ set } setS={ setS } campaignId={ campaignId } />;
							}
						} }
					</TabPanel>
				</CardBody>
			</Card>
			{ campaignId && (
				<p className="abai-editor__foot">
					<Button variant="tertiary" disabled={ busy } onClick={ () => act( async () => onSaved( ( await api.post( `/campaigns/${ campaignId }/duplicate` ) ).campaign, false, true ) ) }>
						{ __( 'Duplicate as a draft', 'oyen-writer' ) }
					</Button>
					{ ! initial.primary &&
						( confirmDelete ? (
							<>
								<span>{ __( 'Delete this campaign? Its upcoming topics are removed; published posts stay.', 'oyen-writer' ) }</span>{ ' ' }
								<Button variant="secondary" isDestructive onClick={ () => act( async () => { await api.del( `/campaigns/${ campaignId }` ); await onSaved( null ); onBack(); } ) }>{ __( 'Delete', 'oyen-writer' ) }</Button>
								<Button variant="tertiary" onClick={ () => setConfirmDelete( false ) }>{ __( 'Cancel', 'oyen-writer' ) }</Button>
							</>
						) : (
							<Button variant="tertiary" isDestructive onClick={ () => setConfirmDelete( true ) }>{ __( 'Delete…', 'oyen-writer' ) }</Button>
						) ) }
				</p>
			) }
		</div>
	);
}

/* ------------------------------------------------------------------ screen */

export default function Campaigns( { status, refresh, goTo, openId, onOpened } ) {
	const [ data, setData ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ open, setOpen ] = useState( openId || null ); // campaign id, 'new', or null
	const [ busy, setBusy ] = useState( false );
	const [ templates, setTemplates ] = useState( null );
	const [ siteCategories, setSiteCategories ] = useState( null );

	const load = async () => {
		try {
			const r = await api.get( '/campaigns' );
			setData( r );
			return r;
		} catch ( e ) {
			setError( errorMessage( e ) );
			return null;
		}
	};
	useEffect( () => {
		load();
		api.get( '/templates' ).then( ( r ) => setTemplates( r.templates ) ).catch( () => setTemplates( [] ) );
		api.get( '/categories' ).then( ( r ) => setSiteCategories( r.categories ) ).catch( () => setSiteCategories( [] ) );
	}, [] );
	useEffect( () => {
		if ( openId ) {
			setOpen( openId );
			onOpened?.();
		}
	}, [ openId ] );

	const primary = useMemo( () => data?.campaigns.find( ( c ) => c.primary ), [ data ] );

	if ( ! data ) {
		return error ? <ErrorNotice message={ error } /> : <Loading />;
	}

	const setStatus = async ( id, st ) => {
		setBusy( true );
		setError( '' );
		try {
			await api.put( `/campaigns/${ id }/status`, { status: st } );
			await load();
			await refresh();
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setBusy( false );
	};

	const onSaved = async ( campaign, statusOnly, duplicated ) => {
		await load();
		await refresh();
		if ( campaign && ( open === 'new' || duplicated ) ) {
			setOpen( campaign.id );
		}
		if ( statusOnly && campaign ) {
			setOpen( null );
			setTimeout( () => setOpen( campaign.id ), 0 );
		}
	};

	if ( open ) {
		const existing = open !== 'new' ? data.campaigns.find( ( c ) => c.id === open ) : null;
		if ( open !== 'new' && ! existing ) {
			setOpen( null );
			return null;
		}
		const initial = existing
			? {
					...existing,
					settings: { ...DEFAULT_SETTINGS, ...existing.settings },
					monetize: { ...DEFAULT_MONETIZE, ...existing.monetize },
			  }
			: blank( primary?.settings );
		return (
			<>
				<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
				<CampaignEditor
					key={ open }
					initial={ initial }
					campaignId={ existing?.id || null }
					status={ status }
					templates={ templates }
					siteCategories={ siteCategories }
					onBack={ () => setOpen( null ) }
					onSaved={ onSaved }
					goTo={ goTo }
				/>
			</>
		);
	}

	return (
		<>
			<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
			<CampaignList data={ data } onOpen={ setOpen } onNew={ () => setOpen( 'new' ) } onStatus={ setStatus } busy={ busy } goTo={ goTo } />
		</>
	);
}

export { DEFAULT_MONETIZE };
