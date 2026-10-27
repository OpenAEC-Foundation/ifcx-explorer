"""Planar NURBS display projection; exact source controls remain in IFCX metadata.

The tolerance is an adaptive sampled-chord criterion, not a certified Hausdorff bound.
"""
from bisect import bisect_right
import math

def point_segment_distance(p,a,b):
    dx=b[0]-a[0];dy=b[1]-a[1];den=dx*dx+dy*dy
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)) if den else 0
    return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)

def spline_polyline(spline,tolerance=.05):
    degree=spline['degree'];knots=spline['knots'];points=spline['control_points'];n=len(points)-1
    if degree<1 or len(knots)!=len(points)+degree+1 or len(points)<=degree or tolerance<=0:raise ValueError('Invalid source spline')
    if max(p['z'] for p in points)-min(p['z'] for p in points)>1e-7:raise ValueError('Non-planar source spline cannot be flattened')
    weights=spline.get('weights') or [1.]*len(points)
    if len(weights)!=len(points) or any(w<=0 or not math.isfinite(w) for w in weights):raise ValueError('Invalid rational weights')
    def evaluate(t):
        span=min(n,max(degree,bisect_right(knots,t)-1))
        work=[[points[j]['x']*weights[j],points[j]['y']*weights[j],weights[j]] for j in range(span-degree,span+1)]
        for r in range(1,degree+1):
            for j in range(degree,r-1,-1):
                i=span-degree+j;den=knots[i+degree-r+1]-knots[i]
                alpha=(t-knots[i])/den if den else 0
                work[j]=[(1-alpha)*a+alpha*b for a,b in zip(work[j-1],work[j])]
        x,y,w=work[degree]
        return [x/w,y/w]
    start=knots[degree];end=knots[n+1];result=[evaluate(start)]
    def segment(a,b,pa,pb,depth=0):
        samples=[(a+(b-a)*t,evaluate(a+(b-a)*t)) for t in [.25,.5,.75]]
        if max(point_segment_distance(p,pa,pb) for t,p in samples)<=tolerance:
            result.append(pb);return
        if depth>=20:raise ValueError('Spline projection did not converge')
        mid,pm=samples[1];segment(a,mid,pa,pm,depth+1);segment(mid,b,pm,pb,depth+1)
    spans=sorted(set(k for k in knots if start<=k<=end))
    for a,b in zip(spans,spans[1:]):segment(a,b,evaluate(a),evaluate(b))
    return result
