"""Draws assets/icon_1024.png (needs cairocffi; only used when the icon changes)."""
import cairocffi as c, math, os
S=1024; s=c.ImageSurface(c.FORMAT_ARGB32,S,S); g=c.Context(s)
def rr(x,y,w,h,r):
    g.new_sub_path()
    for cx,cy,a in((x+w-r,y+r,-90),(x+w-r,y+h-r,0),(x+r,y+h-r,90),(x+r,y+r,180)): g.arc(cx,cy,r,math.radians(a),math.radians(a+90))
    g.close_path()
def rad(x,y,r,st):
    p=c.RadialGradient(x,y,0,x,y,r); [p.add_color_stop_rgba(*q) for q in st]; return p
rr(100,100,824,824,185); p=c.LinearGradient(0,100,0,924); p.add_color_stop_rgb(0,.08,.18,.23); p.add_color_stop_rgb(1,.03,.05,.08); g.set_source(p); g.fill_preserve(); g.clip()
g.set_source(rad(512,120,560,[(0,1,.28,.18,.75),(1,1,.2,.15,0)])); g.paint()
g.set_source(rad(512,560,400,[(0,1,.6,.2,.75),(1,1,.5,.1,0)])); g.paint()
g.translate(512,560); g.rotate(-.42); rr(-275,-140,550,280,140); p=c.LinearGradient(0,-140,0,140); p.add_color_stop_rgb(0,1,.68,.3); p.add_color_stop_rgb(1,.82,.33,.16); g.set_source(p); g.fill_preserve(); g.set_source_rgb(1,.9,.72); g.set_line_width(20); g.stroke()
g.set_line_cap(c.LINE_CAP_ROUND); g.set_line_width(22)
for k in range(-3,4): u=k*66; a=98 if abs(k)<3 else 66; t=1 if k%2 else -1; g.move_to(u,-t*a); g.line_to(u,t*a*.42)
g.stroke(); s.write_to_png(os.path.join(os.path.dirname(os.path.abspath(__file__)),'icon_1024.png'))
