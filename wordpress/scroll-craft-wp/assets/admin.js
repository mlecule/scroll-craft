/**
 * Scroll Craft admin pages: copy buttons (scene list), and the template gallery's category tabs, search and animated preview.
 * Plain JavaScript, no dependencies beyond what WordPress provides. The gallery works without it (a list of cards with a
 * "Use this template" button each); this only adds filtering and the preview.
 */
( function ( wp ) {
	'use strict';
	var __ = wp.i18n.__;
	var sprintf = wp.i18n.sprintf;
	var _n = wp.i18n._n;

	function announce( text ) {
		var r = document.getElementById( 'sc-gallery-status' ) || document.getElementById( 'sc-copy-status' );
		if ( ! r ) { r = document.createElement( 'p' ); r.id = 'sc-copy-status'; r.className = 'screen-reader-text'; r.setAttribute( 'role', 'status' ); r.setAttribute( 'aria-live', 'polite' ); document.body.appendChild( r ); }
		r.textContent = '';
		setTimeout( function () { r.textContent = text; }, 30 );
	}

	/* ---------- copy buttons ---------- */
	document.addEventListener( 'click', function ( e ) {
		var b = e.target.closest ? e.target.closest( '.scroll-craft-copy' ) : null;
		if ( ! b ) { return; }
		var text = b.getAttribute( 'data-copy' ) || '';
		var label = b.textContent;
		function done() { b.textContent = __( 'Copied', 'scroll-craft-wp' ); announce( __( 'Shortcode copied to the clipboard', 'scroll-craft-wp' ) ); setTimeout( function () { b.textContent = label; }, 2000 ); }
		if ( navigator.clipboard && navigator.clipboard.writeText ) { navigator.clipboard.writeText( text ).then( done, done ); return; }
		var t = document.createElement( 'textarea' ); t.value = text; document.body.appendChild( t ); t.select();
		try { document.execCommand( 'copy' ); } catch ( err ) { /* the code is visible and can be selected by hand */ }
		document.body.removeChild( t ); done();
	} );

	/* ---------- gallery ---------- */
	var gallery = document.querySelector( '.scroll-craft-gallery' );
	if ( ! gallery ) { return; }
	var tabs = gallery.querySelector( '.scroll-craft-tabs' );
	var search = document.getElementById( 'sc-gallery-search' );
	var cards = Array.prototype.slice.call( gallery.querySelectorAll( '.scroll-craft-card' ) );
	var sections = Array.prototype.slice.call( gallery.querySelectorAll( '.scroll-craft-cat' ) );
	var empty = document.getElementById( 'sc-gallery-empty' );
	var cat = '';
	if ( tabs ) { tabs.hidden = false; }

	function apply() {
		var q = ( search && search.value || '' ).trim().toLowerCase();
		var shown = 0;
		cards.forEach( function ( card ) {
			var inCat = ! cat || card.parentNode.parentNode.getAttribute( 'data-cat' ) === cat;
			var match = ! q || ( card.getAttribute( 'data-search' ) || '' ).indexOf( q ) >= 0;
			card.hidden = ! ( inCat && match );
			if ( ! card.hidden ) { shown++; }
		} );
		sections.forEach( function ( s ) { s.hidden = ! s.querySelector( '.scroll-craft-card:not([hidden])' ); } );
		if ( empty ) { empty.hidden = shown !== 0; }
		announce( sprintf( /* translators: %d: number of templates shown */ _n( '%d template shown', '%d templates shown', shown, 'scroll-craft-wp' ), shown ) );
	}
	if ( search ) { search.addEventListener( 'input', apply ); }
	if ( tabs ) {
		tabs.addEventListener( 'click', function ( e ) {
			var b = e.target.closest( 'button[data-cat]' );
			if ( ! b ) { return; }
			cat = b.getAttribute( 'data-cat' );
			Array.prototype.forEach.call( tabs.querySelectorAll( 'button' ), function ( x ) { x.setAttribute( 'aria-pressed', x === b ? 'true' : 'false' ); } );
			apply();
		} );
	}

	/* ---------- animated preview ---------- */
	var data = window.ScrollCraftTemplates || {};
	var SIZES = { desktop: [ '100%', 430 ], tablet: [ '820px', 520 ], mobile: [ '390px', 600 ] };
	var reduce = window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	function openPreview( id, opener ) {
		var t = data[ id ];
		if ( ! t || ! window.ScrollCraftPreview ) { return; }
		var card = gallery.querySelector( '.scroll-craft-card[data-id="' + id + '"]' );
		var form = card && card.querySelector( 'form' );
		var wrap = document.createElement( 'div' );
		wrap.className = 'sc-pv';
		var box = document.createElement( 'div' );
		box.className = 'sc-pv__box'; box.setAttribute( 'role', 'dialog' ); box.setAttribute( 'aria-modal', 'true' ); box.setAttribute( 'aria-label', sprintf( /* translators: %s: template name */ __( 'Preview of %s', 'scroll-craft-wp' ), t.name ) );
		wrap.appendChild( box );
		var head = document.createElement( 'div' ); head.className = 'sc-pv__head';
		var h = document.createElement( 'h2' ); h.textContent = t.name; head.appendChild( h );
		var seg = document.createElement( 'div' ); seg.className = 'sc-pv__seg'; seg.setAttribute( 'role', 'group' ); seg.setAttribute( 'aria-label', __( 'Preview screen size', 'scroll-craft-wp' ) );
		var device = 'desktop';
		[ [ 'desktop', __( 'Desktop', 'scroll-craft-wp' ) ], [ 'tablet', __( 'Tablet', 'scroll-craft-wp' ) ], [ 'mobile', __( 'Mobile', 'scroll-craft-wp' ) ] ].forEach( function ( d ) {
			var b = document.createElement( 'button' ); b.type = 'button'; b.textContent = d[ 1 ]; b.setAttribute( 'aria-pressed', d[ 0 ] === 'desktop' ? 'true' : 'false' );
			b.addEventListener( 'click', function () { device = d[ 0 ]; Array.prototype.forEach.call( seg.children, function ( x ) { x.setAttribute( 'aria-pressed', x === b ? 'true' : 'false' ); } ); var s = SIZES[ device ]; if ( inst ) { inst.size( s[ 0 ], s[ 1 ] ); } } );
			seg.appendChild( b );
		} );
		head.appendChild( seg );
		var close = document.createElement( 'button' ); close.type = 'button'; close.className = 'button'; close.textContent = __( 'Close', 'scroll-craft-wp' ); head.appendChild( close );
		var msg = document.createElement( 'p' ); msg.className = 'sc-pv__msg'; msg.setAttribute( 'role', 'status' ); msg.hidden = true;
		var stage = document.createElement( 'div' ); stage.className = 'sc-pv__stage';
		var ctl = document.createElement( 'div' ); ctl.className = 'sc-pv__ctl';
		var play = document.createElement( 'button' ); play.type = 'button'; play.className = 'button'; play.textContent = __( 'Play', 'scroll-craft-wp' );
		var lab = document.createElement( 'label' ); lab.textContent = __( 'Scroll position', 'scroll-craft-wp' ); lab.htmlFor = 'sc-pv-pos';
		var rng = document.createElement( 'input' ); rng.type = 'range'; rng.min = 0; rng.max = 100; rng.value = 40; rng.id = 'sc-pv-pos';
		var out = document.createElement( 'output' ); out.htmlFor = 'sc-pv-pos'; out.textContent = '40%';
		ctl.appendChild( play ); ctl.appendChild( lab ); ctl.appendChild( rng ); ctl.appendChild( out );
		var note = document.createElement( 'p' ); note.className = 'sc-pv__note';
		var needs = ( t.needs || [] ).map( function ( n ) { return n.label; } );
		note.textContent = ( t.demo ? __( 'The pictures here are samples from Scroll Craft. When you use this template they are added to your Media Library and you can replace them with your own.', 'scroll-craft-wp' ) : needs.length ? sprintf( /* translators: %s: what the person will add */ __( 'This is a preview with plain colours. You will add: %s.', 'scroll-craft-wp' ), needs.join( '; ' ) ) : __( 'This is how it will look and move. You can change every word and colour.', 'scroll-craft-wp' ) ) + ( reduce ? ' ' + __( 'Your device asks for less motion, so use the slider instead of Play.', 'scroll-craft-wp' ) : '' );
		var foot = document.createElement( 'div' ); foot.className = 'sc-pv__foot';
		var use = document.createElement( 'button' ); use.type = 'button'; use.className = 'button button-primary'; use.textContent = __( 'Use this template', 'scroll-craft-wp' );
		use.addEventListener( 'click', function () { shut(); if ( form ) { form.submit(); } } );
		foot.appendChild( use );
		[ head, msg, stage, ctl, note, foot ].forEach( function ( n ) { box.appendChild( n ); } );
		document.body.appendChild( wrap );

		var s0 = SIZES.desktop;
		var inst = window.ScrollCraftPreview.create( stage, { title: sprintf( /* translators: %s: template name */ __( 'Live preview of %s', 'scroll-craft-wp' ), t.name ), width: s0[ 0 ], height: s0[ 1 ],
			onState: function ( st ) {
				if ( st.mounted ) { inst.frame.setAttribute( 'data-sc-mounted', '1' ); return; }
				inst.frame.setAttribute( 'data-sc-mounted', '0' );
				msg.hidden = false;
				msg.textContent = __( 'This template cannot be previewed right now. You can still use it.', 'scroll-craft-wp' );
			} } );
		var pos = 0.4;
		var raf = 0;
		function seek( p ) { pos = p; rng.value = Math.round( p * 100 ); out.textContent = Math.round( p * 100 ) + '%'; inst.seek( p ); }
		wp.apiFetch( { path: '/scroll-craft/v1/scenes/preview', method: 'POST', data: { scene: t.scene, template: t.id } } ).then( function ( r ) {
			if ( ! r.ok || ! r.html ) { msg.hidden = false; msg.textContent = __( 'This template cannot be previewed right now. You can still use it.', 'scroll-craft-wp' ); return; }
			inst.render( r.html, pos );
		} ).catch( function () { msg.hidden = false; msg.textContent = __( 'The preview could not load. Check your connection. You can still use the template.', 'scroll-craft-wp' ); } );
		rng.addEventListener( 'input', function () { stop(); seek( parseInt( rng.value, 10 ) / 100 ); } );
		function stop() { if ( raf ) { cancelAnimationFrame( raf ); raf = 0; play.textContent = __( 'Play', 'scroll-craft-wp' ); } }
		play.addEventListener( 'click', function () {
			if ( raf ) { stop(); return; }
			var from = pos >= 0.98 ? 0 : pos; var start = null;
			play.textContent = __( 'Pause', 'scroll-craft-wp' );
			function tick( now ) {
				if ( start === null ) { start = now; }
				var p = Math.min( 1, from + ( now - start ) / 6000 * ( 1 - from ) );
				seek( p );
				if ( p < 1 ) { raf = requestAnimationFrame( tick ); } else { raf = 0; play.textContent = __( 'Play', 'scroll-craft-wp' ); }
			}
			raf = requestAnimationFrame( tick );
		} );

		function shut() { stop(); inst.destroy(); document.removeEventListener( 'keydown', onKey ); if ( wrap.parentNode ) { wrap.parentNode.removeChild( wrap ); } if ( opener && opener.focus ) { opener.focus(); } }
		function onKey( e ) {
			if ( e.key === 'Escape' ) { shut(); return; }
			if ( e.key !== 'Tab' ) { return; }
			var f = box.querySelectorAll( 'button, input, a[href]' );
			var first = f[ 0 ]; var last = f[ f.length - 1 ];
			if ( e.shiftKey && document.activeElement === first ) { e.preventDefault(); last.focus(); }
			else if ( ! e.shiftKey && document.activeElement === last ) { e.preventDefault(); first.focus(); }
		}
		document.addEventListener( 'keydown', onKey );
		close.addEventListener( 'click', shut );
		wrap.addEventListener( 'mousedown', function ( e ) { if ( e.target === wrap ) { shut(); } } );
		close.focus();
	}

	gallery.addEventListener( 'click', function ( e ) {
		var b = e.target.closest( '.scroll-craft-preview-btn' );
		if ( b ) { openPreview( b.getAttribute( 'data-id' ), b ); }
	} );
}( window.wp ) );
