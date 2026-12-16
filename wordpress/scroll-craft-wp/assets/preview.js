/**
 * Scroll Craft: live preview (editor side).
 *
 * window.ScrollCraftPreview.create( host, { title, width, height, onState } ) puts a sandboxed frame in `host`.
 * The frame runs the real engine and CSS; send it the rendered HTML with render( html, position ) and move the
 * playhead with seek( position ). Used by the block editor; a frame is cheap to create and is destroyed with destroy().
 */
( function () {
	'use strict';

	function cfg() { return window.ScrollCraftPreviewConfig || {}; }
	function esc( s ) { return String( s ).replace( /[&<>"]/g, function ( ch ) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ ch ]; } ); }

	function srcdoc() {
		var u = cfg();
		return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
			'<link rel="stylesheet" href="' + esc( u.engineCss ) + '"><link rel="stylesheet" href="' + esc( u.css ) + '">' +
			'<style>html{overflow:hidden}body{margin:0;background:#0b0c10}</style></head><body><div id="sc-mount"></div>' +
			'<script src="' + esc( u.engineJs ) + '"></script><script src="' + esc( u.inner ) + '"></script></body></html>';
	}

	/** Same-origin video addresses a scene wants the engine to fetch. */
	function videoUrls( html ) {
		var out = [];
		var re = /data-sc-src(?:-mobile)?="([^"]+)"/g;
		var m;
		while ( ( m = re.exec( String( html ) ) ) ) {
			var u = m[ 1 ].replace( /&amp;/g, '&' );
			try { if ( new URL( u, location.href ).origin === location.origin && out.indexOf( u ) < 0 ) { out.push( u ); } } catch ( e ) { /* not a URL */ }
		}
		return out;
	}

	function create( host, opts ) {
		opts = opts || {};
		var frame = document.createElement( 'iframe' );
		frame.className = 'scroll-craft-live';
		frame.setAttribute( 'title', opts.title || 'Live preview' );
		// No same-origin: the frame can run scripts but cannot reach the editor or its cookies.
		frame.setAttribute( 'sandbox', 'allow-scripts' );
		frame.setAttribute( 'loading', 'eager' );
		frame.style.cssText = 'display:block;border:0;margin:0 auto;max-width:100%;background:#0b0c10;border-radius:4px;';
		frame.style.width = opts.width || '100%';
		frame.style.height = ( opts.height || 440 ) + 'px';
		var ready = false;
		var queue = [];
		var dead = false;
		var sent = {};
		function send( m ) {
			m.sc = 'preview';
			if ( ready && frame.contentWindow ) { frame.contentWindow.postMessage( m, '*' ); } else { queue.push( m ); }
		}
		function onMessage( e ) {
			if ( dead || ! frame.contentWindow || e.source !== frame.contentWindow ) { return; }
			var d = e.data;
			if ( ! d || d.sc !== 'preview-frame' ) { return; }
			if ( d.type === 'ready' ) {
				ready = true;
				queue.splice( 0 ).forEach( send );
			} else if ( d.type === 'state' && opts.onState ) {
				opts.onState( { mounted: !! d.mounted, error: d.error || '' } );
			} else if ( d.type === 'rects' && opts.onRects ) {
				opts.onRects( d.rects || [], { w: d.w, h: d.h } );
			}
		}
		window.addEventListener( 'message', onMessage );
		frame.srcdoc = srcdoc();
		host.appendChild( frame );
		return {
			frame: frame,
			render: function ( html, p ) {
				// The frame has no origin of its own (sandbox), so the engine could not fetch a scroll video from it. This page can:
				// hand the frame the video's bytes first; it plays them from a local blob and the scrub works like on the website.
				var urls = videoUrls( html ).filter( function ( u ) { return ! sent[ u ]; } );
				Promise.all( urls.map( function ( u ) {
					sent[ u ] = true;
					return fetch( u, { credentials: 'same-origin' } ).then( function ( r ) { return r.ok ? r.arrayBuffer() : null; } ).then( function ( buf ) {
						if ( buf && ! dead ) { send( { type: 'media', url: u, buf: buf } ); }
					} ).catch( function () { delete sent[ u ]; } );
				} ) ).then( function () {
					if ( dead ) { return; }
					// Keep only the latest document while the frame is still loading.
					queue = queue.filter( function ( m ) { return m.type !== 'html'; } );
					send( { type: 'html', html: html, p: p } );
				} );
			},
			seek: function ( p ) {
				queue = queue.filter( function ( m ) { return m.type !== 'seek'; } );
				send( { type: 'seek', p: p } );
			},
			motion: function ( value ) { send( { type: 'motion', value: value } ); },
			/* Editing aids for the Studio: show the layout without animation, move one piece instantly, ask where the pieces are. */
			edit: function ( on, p ) { queue = queue.filter( function ( m ) { return m.type !== 'edit'; } ); send( { type: 'edit', on: !! on, p: p } ); },
			place: function ( index, css ) { send( { type: 'place', i: index, css: css } ); },
			measure: function () { send( { type: 'measure' } ); },
			size: function ( width, height ) {
				frame.style.width = width || '100%';
				frame.style.height = ( height || 440 ) + 'px';
			},
			destroy: function () {
				dead = true;
				window.removeEventListener( 'message', onMessage );
				if ( frame.parentNode ) { frame.parentNode.removeChild( frame ); }
			}
		};
	}

	window.ScrollCraftPreview = { create: create };
}() );
