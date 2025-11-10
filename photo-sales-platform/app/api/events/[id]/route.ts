import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        photographer: {
          select: {
            name: true,
            email: true,
          },
        },
        photos: {
          select: {
            id: true,
            filename: true,
            thumbnail: true,
            path: true,
          },
        },
        _count: {
          select: { photos: true },
        },
      },
    })

    if (!event) {
      return NextResponse.json(
        { error: 'Event not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ event })
  } catch (error) {
    console.error('Get event error:', error)
    return NextResponse.json(
      { error: 'Failed to get event' },
      { status: 500 }
    )
  }
}
